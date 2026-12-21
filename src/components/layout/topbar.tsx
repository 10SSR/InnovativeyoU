"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { onAuthStateChanged, signOut } from "firebase/auth";
import type MiniSearch from "minisearch";
import { getFirebaseAuth } from "@/lib/firebase/client";
import { useCartStore } from "@/stores/cart-store";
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
import { ThemeSwitch } from "@/components/layout/theme-toggle";

interface SearchRowOption {
  href: string;
  label: string;
}

export function TopBar({
  sidebarOpen,
  onToggleSidebar,
  menuToggleRef,
}: {
  sidebarOpen: boolean;
  onToggleSidebar: () => void;
  menuToggleRef: React.RefObject<HTMLButtonElement | null>;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const topbarRef = useRef<HTMLElement>(null);
  const accountTriggerRef = useRef<HTMLButtonElement>(null);
  const signinTriggerRef = useRef<HTMLButtonElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [mounted, setMounted] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  // Auth state
  const [signedIn, setSignedIn] = useState(false);
  const [userLabel, setUserLabel] = useState<string>("Account");
  const [signInModalOpen, setSignInModalOpen] = useState(false);
  const [signInRedirect, setSignInRedirect] = useState<string | undefined>(undefined);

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
    setMounted(true);
  }, []);

  useEffect(() => {
    try {
      const auth = getFirebaseAuth();
      return onAuthStateChanged(auth, (user) => {
        setSignedIn(Boolean(user));
        setUserLabel(user?.displayName || user?.email?.split("@")[0] || "Account");
      });
    } catch {
      return undefined;
    }
  }, []);

  useEffect(() => {
    setAccountMenuOpen(false);
    setSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (topbarRef.current && !topbarRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
        setSearchOpen(false);
        setActiveRowIndex(-1);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (accountMenuOpen) {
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
  }, [accountMenuOpen, searchOpen]);

  // Debounced live search (200ms after 2 chars)
  useEffect(() => {
    const trimmed = sanitizeSearchQuery(query);
    if (trimmed.length < 2) {
      searchAbortRef.current?.abort();
      setSearchResults(EMPTY_SEARCH_RESULTS);
      setSearchError(null);
      setSearchLoading(false);
      setSearchOpen(false);
      setActiveRowIndex(-1);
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

  return (
    <>
      <header className="iyu-topbar" ref={topbarRef}>
        <div className="iyu-wrap">
          <div className="iyu-topbar__bar iyu-glass">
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
                            {kit.pricePaise > 0 && (
                              <span style={{ fontSize: 13, color: "var(--iyu-muted)" }}>
                                {formatINR(kit.pricePaise)}
                              </span>
                            )}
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
                              {product.pricePaise > 0 && (
                                <span style={{ fontSize: 13, color: "var(--iyu-muted)" }}>
                                  {formatINR(product.pricePaise)}
                                </span>
                              )}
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
                  className="iyu-btn iyu-btn--primary iyu-signin"
                  type="button"
                  data-testid="signin-button"
                  onClick={() => openSignIn()}
                >
                  Sign In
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
