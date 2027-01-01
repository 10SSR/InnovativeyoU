"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import type MiniSearch from "minisearch";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { useCartStore } from "@/stores/cart-store";
import { usePartsListStore } from "@/stores/parts-list-store";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { ListChecks } from "lucide-react";
import { sanitizeSearchQuery } from "@/lib/search/config";
import {
  createSearchEngine,
  EMPTY_SEARCH_RESULTS,
  runLocalSearch,
  type SearchIndexItem,
  type SearchIndexPayload,
  type SearchResults,
} from "@/lib/search/engine";
import { FEATURES } from "@/lib/flags";
import { formatINR } from "@/lib/utils/format";
import { SignInModal } from "@/components/auth/signin-modal";
import { ChevronDown } from "lucide-react";
import { getVisibleSidebarGroups, SIDEBAR_FOOTER_ITEMS } from "@/lib/nav";
import { ThemeSwitch } from "@/components/layout/theme-toggle";

interface SearchRowOption {
  href: string;
  label: string;
}

export function TopBar({
  sidebarOpen,
  onToggleSidebar,
  menuToggleRef,
  availableDomains = [],
  deviceVariant = "desktop",
  onExpandLogo,
}: {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  menuToggleRef: React.RefObject<HTMLButtonElement | null>;
  availableDomains?: string[];
  deviceVariant?: "desktop" | "mobile";
  onExpandLogo?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const topbarRef = useRef<HTMLElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const signinTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [openNavMenu, setOpenNavMenu] = useState<string | null>(null);

  const visibleGroups = useMemo(
    () => getVisibleSidebarGroups(availableDomains),
    [availableDomains]
  );

  const navMenus = useMemo(() => {
    const explore = visibleGroups.find((g) => g.label === "Explore")?.items.filter((i) => i.href !== "/") ?? [];
    const sections = visibleGroups.find((g) => g.label === "Sections")?.items ?? [];
    const buildWithIu = visibleGroups.find((g) => g.label === "Build with IU")?.items ?? [];
    const makeIt = visibleGroups.find((g) => g.label === "Make it")?.items ?? [];
    const community = visibleGroups.find((g) => g.label === "Community")?.items ?? [];
    const you = visibleGroups.find((g) => g.label === "You")?.items ?? [];
    const footerResources = SIDEBAR_FOOTER_ITEMS.filter((i) => i.href !== "/about");

    return [
      { id: "build", label: "AI & Workspace", items: buildWithIu },
      { id: "make", label: "Projects", items: makeIt },
      {
        id: "resources",
        label: "Resources",
        items: [
          ...you,
          ...community,
          { testId: "nav-blog", label: "Engineering Guides", href: "/blog", icon: "#i-info" },
          { testId: "nav-faq", label: "FAQ", href: "/faq", icon: "#i-help" },
          ...footerResources,
        ],
      },
      { id: "shop", label: "Shop", items: [...explore, ...sections] },
    ].filter((m) => m.items.length > 0);
  }, [visibleGroups]);

  // Auth state
  const [signedIn, setSignedIn] = useState(false);
  const [userLabel, setUserLabel] = useState<string>("Account");
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [signInRedirect, setSignInRedirect] = useState<string | undefined>(undefined);

  const isShopLive = useIsShopLive();
  const partsListCount = usePartsListStore((s) =>
    s.items.reduce((sum, i) => sum + i.quantity, 0)
  );
  // Cart count
  const items = useCartStore((s) => s.items);
  const totalCount = mounted ? items.reduce((sum, i) => sum + i.quantity, 0) : 0;

  // Search state
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<SearchResults>(EMPTY_SEARCH_RESULTS);
  const [activeRowIndex, setActiveRowIndex] = useState(-1);
  const searchAbortRef = useRef<AbortController | null>(null);
  const indexCacheRef = useRef<SearchIndexPayload | null>(null);
  const engineCacheRef = useRef<MiniSearch<SearchIndexItem> | null>(null);

  useEffect(() => {
    try {
      const auth = getFirebaseAuth();
      return onAuthStateChanged(auth, (user) => {
        setSignedIn(Boolean(user));
        const fullName = user?.displayName?.trim() || "";
        const firstName = fullName ? fullName.split(/\s+/)[0] : "";
        setUserLabel(firstName || user?.email?.split("@")[0] || "Account");
      });
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      setAccountMenuOpen(false);
      setSearchOpen(false);
      setOpenNavMenu(null);
    });
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (topbarRef.current && !topbarRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
        setSearchOpen(false);
        setOpenNavMenu(null);
        setActiveRowIndex(-1);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (openNavMenu) {
          setOpenNavMenu(null);
        } else if (accountMenuOpen) {
          setAccountMenuOpen(false);
          accountTriggerRef.current?.focus();
        } else if (searchOpen) {
          setSearchOpen(false);
          setActiveRowIndex(-1);
          searchInputRef.current?.focus();
        }
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [accountMenuOpen, searchOpen, openNavMenu]);

  // Debounced live search (200ms after 2 chars)
  useEffect(() => {
    const trimmed = sanitizeSearchQuery(query);
    if (trimmed.length < 2) {
      searchAbortRef.current?.abort();
      queueMicrotask(() => {
        setSearchResults(EMPTY_SEARCH_RESULTS);
        setSearchError(null);
        setSearchLoading(false);
        setSearchOpen(false);
        setActiveRowIndex(-1);
      });
      return;
    }

    const timer = window.setTimeout(async () => {
      searchAbortRef.current?.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setSearchLoading(true);
      setSearchError(null);
      setSearchOpen(true);

      try {
        let payload = indexCacheRef.current;
        if (!payload) {
          const res = await fetch("/api/search/index", { signal: controller.signal });
          if (!res.ok) throw new Error("Search index unavailable");
          payload = (await res.json()) as SearchIndexPayload;
          if (!controller.signal.aborted) {
            indexCacheRef.current = payload;
            engineCacheRef.current = createSearchEngine(payload.items ?? []);
          }
        }
        if (controller.signal.aborted) return;
        const itemsList = payload.items ?? [];
        const engine = engineCacheRef.current ?? createSearchEngine(itemsList);
        engineCacheRef.current = engine;
        const computed = runLocalSearch(engine, itemsList, trimmed, {
          synonyms: payload.synonyms,
          kitLimit: 4,
          productLimit: 6,
        });
        setSearchResults(computed);
        setActiveRowIndex(-1);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setSearchError("Search is unavailable right now");
        setSearchResults(EMPTY_SEARCH_RESULTS);
      } finally {
        if (!controller.signal.aborted) {
          setSearchLoading(false);
        }
      }
    }, 200);

    return () => window.clearTimeout(timer);
  }, [query]);

  const flatRows: SearchRowOption[] = useMemo(() => {
    const rows: SearchRowOption[] = [];
    for (const kit of searchResults.kits.slice(0, 4)) {
      rows.push({ href: `/kits/${kit.slug}`, label: kit.name });
    }
    for (const product of searchResults.products.slice(0, 6)) {
      rows.push({ href: `/products/${product.slug}`, label: product.name });
    }
    const trimmed = sanitizeSearchQuery(query);
    if (rows.length === 0 && trimmed.length >= 2 && !searchLoading && !searchError) {
      rows.push({ href: `/ai?q=${encodeURIComponent(trimmed)}`, label: "Ask the AI assistant" });
    }
    return rows;
  }, [searchResults, query, searchLoading, searchError]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = sanitizeSearchQuery(query);
    if (!trimmed) return;
    if (activeRowIndex >= 0 && flatRows[activeRowIndex]) {
      setSearchOpen(false);
      router.push(flatRows[activeRowIndex].href);
      return;
    }
    setSearchOpen(false);
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!searchOpen || flatRows.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveRowIndex((prev) => (prev + 1) % flatRows.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveRowIndex((prev) => (prev <= 0 ? flatRows.length - 1 : prev - 1));
    }
  };

  const openSignIn = useCallback((redirect?: string) => {
    setSignInRedirect(redirect);
    setSignInModalOpen(true);
  }, []);

  const handleSignOut = async () => {
    setAccountMenuOpen(false);
    try {
      const auth = getFirebaseAuth();
      await signOut(auth);
      await fetch("/api/auth/session", { method: "DELETE" }).catch(() => {});
      router.refresh();
    } catch {
      // ignore
    }
  };

  const trimmedQuery = sanitizeSearchQuery(query);
  const hasMatches = searchResults.kits.length > 0 || searchResults.products.length > 0;

  const isMobile = deviceVariant === "mobile";

  return (
    <>
      <header className="iyu-topbar" ref={topbarRef}>
        <div className={isMobile ? "iyu-wrap" : "iyu-topbar__inner"}>
          <div className={isMobile ? "iyu-topbar__bar iyu-glass" : "iyu-topbar__bar"}>
            <button
              ref={menuToggleRef}
              className="iyu-iconbtn iyu-menu-btn"
              type="button"
              aria-label={sidebarOpen ? "Close menu" : "Open menu"}
              aria-expanded={sidebarOpen}
              aria-controls="site-sidebar"
              data-testid="menu-toggle"
              onClick={onToggleSidebar}
            >
              <svg aria-hidden="true">
                <use href="#i-menu" />
              </svg>
            </button>

            <div className="iyu-topnav-brand" data-testid="brand">
              <button
                type="button"
                className="iyu-topnav-brand__logo-btn"
                onClick={onExpandLogo}
                aria-label="Expand InnovativeyoU logo"
                data-testid="brand-logo-expand"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="iyu-topnav-brand__mark iyu-topnav-brand__mark--dark"
                  src="/images/logo.dark.svg"
                  alt="InnovativeyoU"
                  width={36}
                  height={36}
                />
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  className="iyu-topnav-brand__mark iyu-topnav-brand__mark--light"
                  src="/images/logo.light.svg"
                  alt="InnovativeyoU"
                  width={36}
                  height={36}
                />
              </button>
              <Link className="iyu-topnav-brand__text" href="/" aria-label="InnovativeyoU home">
                <span className="iyu-topnav-brand__name">InnovativeyoU</span>
                <span className="iyu-topnav-brand__tag">Build · Learn · Innovate</span>
              </Link>
            </div>

            {!isMobile && (
              <>
                <nav className="iyu-topnav" aria-label="Main navigation">
                  <Link
                    href="/"
                    className={`iyu-topnav__link${pathname === "/" ? " is-active" : ""}`}
                    data-testid="topnav-home"
                  >
                    <svg width="15" height="15" aria-hidden="true">
                      <use href="#i-home" />
                    </svg>
                    Home
                  </Link>

                  {navMenus.map((menu) => {
                    const isOpen = openNavMenu === menu.id;
                    const isGroupActive = menu.items.some(
                      (item) => pathname === item.href || (item.href !== "/" && pathname.startsWith(`${item.href}/`))
                    );
                    return (
                      <div key={menu.id} className="iyu-topnav__item">
                        <button
                          type="button"
                          data-menu={menu.id}
                          className={`iyu-topnav__btn${isGroupActive ? " is-active" : ""}`}
                          aria-expanded={isOpen}
                          onClick={() => setOpenNavMenu(isOpen ? null : menu.id)}
                        >
                          {menu.id === "build" && (
                            <svg className="iyu-topnav__spark" width="14" height="14" aria-hidden="true">
                              <use href="#i-spark" />
                            </svg>
                          )}
                          {menu.label}
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </button>
                        {isOpen && (
                          <div className="iyu-topnav__menu" role="menu">
                            {menu.items.map((item) => (
                              <Link
                                key={item.testId}
                                href={item.href}
                                role="menuitem"
                                data-testid={item.testId}
                                className={`iyu-topnav__menu-link${pathname === item.href ? " is-active" : ""}`}
                                onClick={() => setOpenNavMenu(null)}
                              >
                                <svg width="16" height="16" aria-hidden="true">
                                  <use href={item.icon} />
                                </svg>
                                <span>{item.label}</span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  <Link
                    href="/community"
                    className={`iyu-topnav__link${pathname.startsWith("/community") ? " is-active" : ""}`}
                    data-testid="topnav-community"
                  >
                    Community
                  </Link>

                  <Link
                    href="/about"
                    className={`iyu-topnav__link${pathname === "/about" ? " is-active" : ""}`}
                  >
                    About
                  </Link>
                </nav>
              </>
            )}

            <form
              className="iyu-search"
              role="search"
              action="/search"
              method="get"
              data-testid="search-form"
              onSubmit={handleSearchSubmit}
            >
              <svg aria-hidden="true">
                <use href="#i-search" />
              </svg>
              <label className="iyu-sr-only" htmlFor="site-search">
                Search components, kits or projects
              </label>
              <input
                ref={searchInputRef}
                id="site-search"
                name="q"
                type="search"
                role="combobox"
                aria-autocomplete="list"
                placeholder="Search components, kits or projects..."
                autoComplete="off"
                aria-controls="search-panel"
                aria-expanded={searchOpen}
                data-testid="search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => {
                  if (trimmedQuery.length >= 2) setSearchOpen(true);
                }}
                onKeyDown={handleSearchKeyDown}
              />
              <div
                className="iyu-search__panel iyu-glass"
                id="search-panel"
                role="listbox"
                hidden={!searchOpen}
                data-testid="search-panel"
              >
                {searchLoading && !hasMatches ? (
                  <div className="iyu-empty">Searching…</div>
                ) : searchError ? (
                  <div className="iyu-empty iyu-error">{searchError}</div>
                ) : hasMatches ? (
                  <>
                    {searchResults.kits.length > 0 && (
                      <>
                        <div className="iyu-search__group">Project Kits</div>
                        {searchResults.kits.slice(0, 4).map((kit, idx) => (
                          <Link
                            key={kit.id}
                            href={`/kits/${kit.slug}`}
                            role="option"
                            aria-selected={activeRowIndex === idx}
                            className="iyu-search__row"
                            onClick={() => setSearchOpen(false)}
                          >
                            <span style={{ flex: 1, fontWeight: 500 }}>{kit.name}</span>
                            <span style={{ fontSize: 13, color: "var(--iyu-muted)" }}>
                              {isShopLive && kit.pricePaise > 0
                                ? formatINR(kit.pricePaise)
                                : "Coming soon"}
                            </span>
                          </Link>
                        ))}
                      </>
                    )}
                    {searchResults.products.length > 0 && (
                      <>
                        <div className="iyu-search__group">Components</div>
                        {searchResults.products.slice(0, 6).map((product, idx) => {
                          const rowIdx = searchResults.kits.slice(0, 4).length + idx;
                          return (
                            <Link
                              key={product.id}
                              href={`/products/${product.slug}`}
                              role="option"
                              aria-selected={activeRowIndex === rowIdx}
                              className="iyu-search__row"
                              onClick={() => setSearchOpen(false)}
                            >
                              <span style={{ flex: 1, fontWeight: 500 }}>{product.name}</span>
                              <span style={{ fontSize: 13, color: "var(--iyu-muted)" }}>
                                {isShopLive && product.pricePaise > 0
                                  ? formatINR(product.pricePaise)
                                  : "Coming soon"}
                              </span>
                            </Link>
                          );
                        })}
                      </>
                    )}
                  </>
                ) : trimmedQuery.length >= 2 ? (
                  <div className="iyu-empty">
                    <p style={{ margin: "0 0 10px" }}>No results for &ldquo;{trimmedQuery}&rdquo;</p>
                    <Link
                      href={`/ai?q=${encodeURIComponent(trimmedQuery)}`}
                      role="option"
                      aria-selected={activeRowIndex === 0}
                      className="iyu-btn iyu-btn--primary iyu-btn--sm"
                      onClick={() => setSearchOpen(false)}
                    >
                      Ask the AI assistant
                    </Link>
                  </div>
                ) : null}
              </div>
            </form>

            <div className="iyu-actions">
              <ThemeSwitch variant="compact" />
              {FEATURES.wishlist &&
                (signedIn ? (
                  <Link
                    className="iyu-iconbtn"
                    href="/account/wishlist"
                    aria-label="Wishlist"
                    data-testid="wishlist-button"
                  >
                    <svg aria-hidden="true">
                      <use href="#i-heart" />
                    </svg>
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="iyu-iconbtn"
                    aria-label="Wishlist"
                    data-testid="wishlist-button"
                    onClick={() => openSignIn("/account/wishlist")}
                  >
                    <svg aria-hidden="true">
                      <use href="#i-heart" />
                    </svg>
                  </button>
                ))}

              {isShopLive ? (
                <Link
                  className="iyu-iconbtn"
                  href="/cart"
                  aria-label="Cart"
                  data-testid="cart-button"
                >
                  <svg aria-hidden="true">
                    <use href="#i-cart" />
                  </svg>
                  <span className="iyu-badge" data-testid="cart-count" hidden={totalCount === 0}>
                    {totalCount}
                  </span>
                </Link>
              ) : (
                <Link
                  className="iyu-iconbtn"
                  href="/parts-list"
                  aria-label="My parts list"
                  title="My parts list"
                  data-testid="parts-list-nav-button"
                >
                  <ListChecks className="h-4.5 w-4.5" aria-hidden="true" />
                  <span
                    className="iyu-badge"
                    data-testid="parts-list-count"
                    hidden={partsListCount === 0}
                  >
                    {partsListCount}
                  </span>
                </Link>
              )}

              {signedIn ? (
                <div style={{ position: "relative" }}>
                  <button
                    ref={accountTriggerRef}
                    className="iyu-btn iyu-btn--primary iyu-signin"
                    type="button"
                    aria-expanded={accountMenuOpen}
                    aria-controls="menu-account"
                    data-testid="signin-button"
                    onClick={() => setAccountMenuOpen((v) => !v)}
                  >
                    {userLabel}
                  </button>
                  <ul
                    className="iyu-glass"
                    id="menu-account"
                    style={{
                      position: "absolute",
                      top: "calc(100% + 10px)",
                      right: 0,
                      minWidth: 200,
                      padding: 8,
                      borderRadius: "var(--iyu-r-md)",
                      zIndex: 70,
                      listStyle: "none",
                      margin: 0,
                      background: "var(--iyu-glass-strong)",
                    }}
                    hidden={!accountMenuOpen}
                  >
                    <li>
                      <Link
                        className="iyu-side__link"
                        href="/history"
                        data-testid="account-menu-history"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        History
                      </Link>
                    </li>
                    <li>
                      <Link
                        className="iyu-side__link"
                        href="/account/orders"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        Orders
                      </Link>
                    </li>
                    <li>
                      <Link
                        className="iyu-side__link"
                        href="/account"
                        onClick={() => setAccountMenuOpen(false)}
                      >
                        Account
                      </Link>
                    </li>
                    <li>
                      <button
                        type="button"
                        className="iyu-side__link"
                        style={{ width: "100%", border: 0, background: "transparent", textAlign: "left" }}
                        onClick={handleSignOut}
                      >
                        Sign out
                      </button>
                    </li>
                  </ul>
                </div>
              ) : (
                <button
                  ref={signinTriggerRef}
                  className="iyu-iconbtn iyu-signin-icon"
                  type="button"
                  aria-label="Sign In"
                  title="Sign In"
                  data-testid="signin-button"
                  onClick={() => openSignIn()}
                >
                  <svg aria-hidden="true">
                    <use href="#i-user" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <SignInModal
        open={signInModalOpen}
        onClose={() => setSignInModalOpen(false)}
        redirectTo={signInRedirect}
        returnFocusRef={signinTriggerRef}
      />
    </>
  );
}
