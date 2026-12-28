"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { useCartStore } from "@/stores/cart-store";
import { usePartsListStore } from "@/stores/parts-list-store";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { ListChecks } from "lucide-react";
import { sanitizeSearchQuery } from "@/lib/search/config";
import type MiniSearch from "minisearch";
import {
  createSearchEngine,
  EMPTY_SEARCH_RESULTS,
  runLocalSearch,
  type SearchIndexItem,
  type SearchIndexPayload,
  type SearchResults,
} from "@/lib/search/engine";
import { formatINR } from "@/lib/utils/format";
import type { Category } from "@/types/domain";
import { SignInModal } from "@/components/auth/signin-modal";

const RESOURCE_LINKS = [
  { href: "/compatibility", label: "Compatibility Checker" },
  { href: "/workspace", label: "Project Workspace" },
  { href: "/faq", label: "FAQ" },
  { href: "/contact", label: "Contact Support" },
];

interface SearchRowOption {
  href: string;
  label: string;
}

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();

  const headerRef = useRef<HTMLElement>(null);
  const productsTriggerRef = useRef<HTMLButtonElement>(null);
  const resourcesTriggerRef = useRef<HTMLButtonElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const signinTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const mounted = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<"products" | "resources" | "account" | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);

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

  // Auth subscription + automatic server __session cookie sync when client is signed in
  const syncedUidRef = useRef<string | null>(null);
  useEffect(() => {
    try {
      const auth = getFirebaseAuth();
      return onAuthStateChanged(auth, async (user) => {
        setSignedIn(Boolean(user));
        setUserLabel(user?.displayName || user?.email?.split("@")[0] || "Account");
        if (user && syncedUidRef.current !== user.uid) {
          syncedUidRef.current = user.uid;
          try {
            let idToken = await user.getIdToken(false);
            let res = await fetch("/api/auth/session", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ idToken }),
            });
            if (!res.ok) {
              // Retry once with a force-refreshed ID token
              idToken = await user.getIdToken(true);
              res = await fetch("/api/auth/session", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ idToken }),
              });
            }
            if (res.ok && typeof window !== "undefined") {
              const refreshKey = `iyou-sess-ref:${user.uid}`;
              if (!window.sessionStorage.getItem(refreshKey)) {
                window.sessionStorage.setItem(refreshKey, "1");
                router.refresh();
              }
            } else {
              // Allow retry on future navigation/auth events
              syncedUidRef.current = null;
            }
          } catch {
            syncedUidRef.current = null;
          }
        } else if (!user) {
          syncedUidRef.current = null;
        }
      });
    } catch {
      return undefined;
    }
  }, [router]);

  // Fetch categories for Products dropdown
  useEffect(() => {
    let active = true;
    fetch("/api/categories")
      .then((res) => (res.ok ? res.json() : { categories: [] }))
      .then((data) => {
        if (active && Array.isArray(data.categories)) {
          setCategories(data.categories);
        }
      })
      .catch(() => {
        if (active) setCategories([]);
      });
    return () => {
      active = false;
    };
  }, []);

  // Close menus on route change
  useEffect(() => {
    queueMicrotask(() => {
      setOpenDropdown(null);
      setMobileOpen(false);
      setSearchOpen(false);
    });
  }, [pathname]);

  // Outside click & Escape handling for dropdowns and search
  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenDropdown(null);
        setSearchOpen(false);
        setActiveRowIndex(-1);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (openDropdown === "products") {
          setOpenDropdown(null);
          productsTriggerRef.current?.focus();
        } else if (openDropdown === "resources") {
          setOpenDropdown(null);
          resourcesTriggerRef.current?.focus();
        } else if (openDropdown === "account") {
          setOpenDropdown(null);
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
  }, [openDropdown, searchOpen]);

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

    return () => {
      window.clearTimeout(timer);
    };
  }, [query]);

  // Flatten selectable rows for arrow-key navigation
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
    setOpenDropdown(null);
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

  return (
    <>
      <header className="iyu-header" ref={headerRef}>
        <div className="iyu-wrap">
          <div className="iyu-header__bar iyu-glass">
            <Link
              className="iyu-brand"
              href="/"
              aria-label="InnovativeyoU home"
              data-testid="brand"
            >
              <img
                className="iyu-brand__mark rounded-lg object-contain"
                src="/images/brand-mark.png"
                alt=""
                width={40}
                height={40}
              />
              <span className="iyu-brand__text">
                <span className="iyu-brand__name">InnovativeyoU</span>
                <span className="iyu-brand__tag">Dream · Design · Build</span>
              </span>
            </Link>

            <nav
              className="iyu-nav"
              id="site-nav"
              aria-label="Main"
              data-open={mobileOpen ? "true" : undefined}
            >
              <ul className="iyu-nav__list">
                <li>
                  <Link
                    className="iyu-nav__link"
                    href="/"
                    aria-current={pathname === "/" ? "page" : undefined}
                    data-testid="nav-home"
                  >
                    <svg aria-hidden="true">
                      <use href="#i-home" />
                    </svg>
                    Home
                  </Link>
                </li>

                <li>
                  <Link
                    className="iyu-nav__link"
                    href="/kits"
                    aria-current={pathname.startsWith("/kits") ? "page" : undefined}
                    data-testid="nav-kits"
                  >
                    Project Kits
                  </Link>
                </li>

                <li>
                  <Link
                    className="iyu-nav__link"
                    href="/ai"
                    aria-current={
                      pathname.startsWith("/ai") || pathname.startsWith("/assistant")
                        ? "page"
                        : undefined
                    }
                    data-testid="nav-ai"
                  >
                    AI Assistant
                    <span className="iyu-nav__ai-spark" aria-hidden="true">
                      <svg>
                        <use href="#i-spark" />
                      </svg>
                    </span>
                  </Link>
                </li>

                <li className="iyu-dropdown">
                  <button
                    ref={resourcesTriggerRef}
                    className="iyu-nav__trigger"
                    type="button"
                    aria-expanded={openDropdown === "resources"}
                    aria-controls="menu-resources"
                    data-testid="nav-resources-trigger"
                    onClick={() =>
                      setOpenDropdown((prev) => (prev === "resources" ? null : "resources"))
                    }
                  >
                    Resources
                    <svg aria-hidden="true">
                      <use href="#i-chev" />
                    </svg>
                  </button>
                  <ul
                    className="iyu-dropdown__menu iyu-glass"
                    id="menu-resources"
                    hidden={openDropdown !== "resources"}
                    data-testid="nav-resources-menu"
                    data-source="pages-that-exist"
                  >
                    {RESOURCE_LINKS.map((item) => (
                      <li key={item.href}>
                        <Link
                          className="iyu-dropdown__item"
                          href={item.href}
                          onClick={() => setOpenDropdown(null)}
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>

                <li className="iyu-dropdown">
                  <button
                    ref={productsTriggerRef}
                    className="iyu-nav__trigger"
                    type="button"
                    aria-expanded={openDropdown === "products"}
                    aria-controls="menu-products"
                    data-testid="nav-products-trigger"
                    onClick={() =>
                      setOpenDropdown((prev) => (prev === "products" ? null : "products"))
                    }
                  >
                    Products
                    <svg aria-hidden="true">
                      <use href="#i-chev" />
                    </svg>
                  </button>
                  <ul
                    className="iyu-dropdown__menu iyu-glass"
                    id="menu-products"
                    hidden={openDropdown !== "products"}
                    data-testid="nav-products-menu"
                    data-source="categories"
                  >
                    {categories.length > 0 ? (
                      <>
                        {categories.map((cat) => (
                          <li key={cat.id}>
                            <Link
                              className="iyu-dropdown__item"
                              href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                              onClick={() => setOpenDropdown(null)}
                            >
                              {cat.name}
                            </Link>
                          </li>
                        ))}
                        <li>
                          <Link
                            className="iyu-dropdown__item"
                            href="/shop"
                            onClick={() => setOpenDropdown(null)}
                          >
                            All products
                          </Link>
                        </li>
                      </>
                    ) : (
                      <li>
                        <Link
                          className="iyu-dropdown__item"
                          href="/shop"
                          onClick={() => setOpenDropdown(null)}
                        >
                          All products
                        </Link>
                      </li>
                    )}
                  </ul>
                </li>

                <li>
                  <Link
                    className="iyu-nav__link"
                    href="/about"
                    aria-current={pathname === "/about" ? "page" : undefined}
                    data-testid="nav-about"
                  >
                    About
                  </Link>
                </li>
              </ul>
            </nav>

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
                placeholder="Search for components, kits or projects..."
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
                        {searchResults.kits.slice(0, 4).map((kit, idx) => {
                          const rowIdx = idx;
                          return (
                            <Link
                              key={kit.id}
                              href={`/kits/${kit.slug}`}
                              role="option"
                              aria-selected={activeRowIndex === rowIdx}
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
                          );
                        })}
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
              {signedIn ? (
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
              )}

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
                <div className="iyu-dropdown">
                  <button
                    ref={accountTriggerRef}
                    className="iyu-btn iyu-btn--primary iyu-signin"
                    type="button"
                    aria-expanded={openDropdown === "account"}
                    aria-controls="menu-account"
                    data-testid="signin-button"
                    onClick={() =>
                      setOpenDropdown((prev) => (prev === "account" ? null : "account"))
                    }
                  >
                    {userLabel}
                  </button>
                  <ul
                    className="iyu-dropdown__menu iyu-glass"
                    id="menu-account"
                    style={{ left: "auto", right: 0 }}
                    hidden={openDropdown !== "account"}
                  >
                    <li>
                      <Link
                        className="iyu-dropdown__item"
                        href="/account/orders"
                        onClick={() => setOpenDropdown(null)}
                      >
                        Orders
                      </Link>
                    </li>
                    <li>
                      <Link
                        className="iyu-dropdown__item"
                        href="/account"
                        onClick={() => setOpenDropdown(null)}
                      >
                        Account
                      </Link>
                    </li>
                    <li>
                      <button
                        type="button"
                        className="iyu-dropdown__item"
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
                  className="iyu-btn iyu-btn--primary iyu-signin"
                  type="button"
                  data-testid="signin-button"
                  onClick={() => openSignIn()}
                >
                  Sign In
                </button>
              )}

              <button
                className="iyu-iconbtn iyu-menu-btn"
                type="button"
                aria-label={mobileOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileOpen}
                aria-controls="site-nav"
                data-testid="menu-toggle"
                onClick={() => setMobileOpen((v) => !v)}
              >
                <svg aria-hidden="true">
                  <use href="#i-menu" />
                </svg>
              </button>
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

export { SiteHeader as Header };
