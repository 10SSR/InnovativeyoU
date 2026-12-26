"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Sparkles,
  Layers,
  Cpu,
  History,
  Trash2,
  ArrowRight,
  X,
  Tag,
} from "lucide-react";
import { SEARCH_CONFIG, sanitizeSearchQuery } from "@/lib/search/config";
import {
  EMPTY_SEARCH_RESULTS,
  getHighlightSegments,
  runLocalSearch,
  type SearchIndexItem,
  type SearchResults,
} from "@/lib/search/engine";
import {
  getCachedSearchState,
  loadSearchIndex,
  preloadSearchIndexOnIdle,
} from "@/lib/search/client-cache";
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearchesServerSnapshot,
  getRecentSearchesSnapshot,
  subscribeRecentSearches,
} from "@/lib/search/recent";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils/cn";

function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = useMemo(() => getHighlightSegments(text, query), [text, query]);
  return (
    <>
      {segments.map((seg, i) =>
        seg.matched ? (
          <mark
            key={i}
            className="rounded bg-accent/25 px-0.5 text-accent font-semibold"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </>
  );
}

interface FlatOption {
  id: string;
  href: string;
  label: string;
  type: "kit" | "suggestion" | "product" | "recent" | "view-all" | "ai";
}

export function LiveSearchInput({
  variant = "header",
  placeholder = "Search ESP32, sensors, kits, or 'arduno'...",
  initialValue = "",
  onSubmitted,
  onMobileClose,
  autoFocus = false,
}: {
  variant?: "header" | "hero" | "mobile-overlay";
  placeholder?: string;
  initialValue?: string;
  onSubmitted?: (q: string) => void;
  onMobileClose?: () => void;
  autoFocus?: boolean;
}) {
  const router = useRouter();
  const listboxId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const [query, setQuery] = useState(initialValue);
  const [open, setOpen] = useState(variant === "mobile-overlay");
  const [loadingIndex, setLoadingIndex] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [results, setResults] = useState<SearchResults>(EMPTY_SEARCH_RESULTS);

  const recent = useSyncExternalStore(
    subscribeRecentSearches,
    getRecentSearchesSnapshot,
    getRecentSearchesServerSnapshot
  );

  useEffect(() => {
    preloadSearchIndexOnIdle();
  }, []);

  useEffect(() => {
    if (autoFocus) {
      inputRef.current?.focus();
    }
  }, [autoFocus]);

  // Close on outside click
  useEffect(() => {
    if (variant === "mobile-overlay") return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [variant]);

  const logSearchAnalytics = (
    q: string,
    count: number,
    action: string,
    extra?: { correctedQuery?: string | null; stepUsed?: number }
  ) => {
    const cleaned = sanitizeSearchQuery(q);
    if (!cleaned) return;
    fetch("/api/search/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: cleaned,
        correctedQuery: extra?.correctedQuery ?? null,
        stepUsed: extra?.stepUsed ?? 1,
        resultsCount: count,
        action,
      }),
    }).catch(() => {});
  };

  const handleQueryChange = (val: string) => {
    setQuery(val);
    setOpen(true);
    setActiveIndex(-1);

    const cleaned = sanitizeSearchQuery(val);
    if (!cleaned) {
      setResults(EMPTY_SEARCH_RESULTS);
      return;
    }

    const seq = ++seqRef.current;
    const cached = getCachedSearchState();

    if (cached) {
      const localRes = runLocalSearch(cached.engine, cached.payload.items, cleaned, {
        categories: cached.payload.categories,
        synonyms: cached.payload.synonyms,
        vocabulary: cached.vocabulary,
        fallbackConfig: cached.payload.fallbackConfig,
        kitLimit: SEARCH_CONFIG.dropdownLimits.kits,
        productLimit: SEARCH_CONFIG.dropdownLimits.products,
      });
      setResults(localRes);
      return;
    }

    setLoadingIndex(true);
    loadSearchIndex()
      .then((state) => {
        if (seq !== seqRef.current) return;
        const localRes = runLocalSearch(state.engine, state.payload.items, cleaned, {
          categories: state.payload.categories,
          synonyms: state.payload.synonyms,
          vocabulary: state.vocabulary,
          fallbackConfig: state.payload.fallbackConfig,
          kitLimit: SEARCH_CONFIG.dropdownLimits.kits,
          productLimit: SEARCH_CONFIG.dropdownLimits.products,
        });
        setResults(localRes);
        setLoadingIndex(false);
      })
      .catch(() => {
        if (seq !== seqRef.current) return;
        setLoadingIndex(false);
      });
  };

  // Step 2: Async Gemini interpretation ONLY when Step 1 is below low confidence,
  // debounced ~600ms with >= 4 characters
  useEffect(() => {
    const cleaned = sanitizeSearchQuery(query);
    if (
      !results.needsStep2 ||
      cleaned.length < SEARCH_CONFIG.aiInterpretMinChars ||
      loadingIndex
    ) {
      return;
    }
    const seq = seqRef.current;
    const timer = setTimeout(() => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      fetch("/api/search/interpret", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: cleaned,
          kitLimit: SEARCH_CONFIG.dropdownLimits.kits,
          productLimit: SEARCH_CONFIG.dropdownLimits.products,
        }),
        signal: controller.signal,
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!data || seq !== seqRef.current || !data.results) return;
          setResults({
            ...EMPTY_SEARCH_RESULTS,
            ...data.results,
          });
        })
        .catch(() => {});
    }, SEARCH_CONFIG.aiInterpretDebounceMs);
    return () => clearTimeout(timer);
  }, [query, results.needsStep2, loadingIndex]);

  // Analytics: log settled queries after 800ms pause
  useEffect(() => {
    const cleaned = sanitizeSearchQuery(query);
    if (!cleaned || !open) return;
    const total = results.totalKits + results.totalProducts;
    const timer = setTimeout(() => {
      logSearchAnalytics(cleaned, total, "settle", {
        correctedQuery: results.correctedQuery,
        stepUsed: results.stepUsed,
      });
    }, SEARCH_CONFIG.analyticsSettleMs);
    return () => clearTimeout(timer);
  }, [query, open, results.totalKits, results.totalProducts, results.correctedQuery, results.stepUsed]);

  const cleanedQuery = sanitizeSearchQuery(query);
  const showDropdown = open || variant === "mobile-overlay";

  const flatOptions = useMemo<FlatOption[]>(() => {
    if (!cleanedQuery) {
      return recent.map((r, i) => ({
        id: `${listboxId}-recent-${i}`,
        href: `/search?q=${encodeURIComponent(r)}`,
        label: r,
        type: "recent",
      }));
    }
    const opts: FlatOption[] = [];
    results.kits.forEach((k, i) => {
      opts.push({
        id: `${listboxId}-kit-${i}`,
        href: `/kits/${k.slug}`,
        label: k.name,
        type: "kit",
      });
    });
    results.suggestions.forEach((s, i) => {
      opts.push({
        id: `${listboxId}-sug-${i}`,
        href: s.categorySlug
          ? `/categories/${s.categorySlug}`
          : `/search?q=${encodeURIComponent(s.query)}`,
        label: s.label,
        type: "suggestion",
      });
    });
    results.products.forEach((p, i) => {
      opts.push({
        id: `${listboxId}-prod-${i}`,
        href: `/products/${p.slug}`,
        label: p.name,
        type: "product",
      });
    });
    if (results.kits.length + results.products.length > 0) {
      opts.push({
        id: `${listboxId}-view-all`,
        href: `/search?q=${encodeURIComponent(cleanedQuery)}`,
        label: `View all results for "${cleanedQuery}"`,
        type: "view-all",
      });
    } else if (!loadingIndex) {
      opts.push({
        id: `${listboxId}-ai`,
        href: `/assistant?prompt=${encodeURIComponent(cleanedQuery)}`,
        label: `Ask InnovativeyoU AI about "${cleanedQuery}"`,
        type: "ai",
      });
    }
    return opts;
  }, [cleanedQuery, recent, results, listboxId, loadingIndex]);

  const navigateTo = (href: string, searchTerm?: string) => {
    if (searchTerm) {
      addRecentSearch(searchTerm);
      logSearchAnalytics(
        searchTerm,
        results.totalKits + results.totalProducts,
        "click"
      );
    }
    setOpen(false);
    setActiveIndex(-1);
    onMobileClose?.();
    router.push(href);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeIndex >= 0 && flatOptions[activeIndex]) {
      const opt = flatOptions[activeIndex]!;
      navigateTo(opt.href, cleanedQuery || opt.label);
      return;
    }
    if (!cleanedQuery) return;
    addRecentSearch(cleanedQuery);
    logSearchAnalytics(
      cleanedQuery,
      results.totalKits + results.totalProducts,
      "enter"
    );
    setOpen(false);
    onSubmitted?.(cleanedQuery);
    onMobileClose?.();
    router.push(`/search?q=${encodeURIComponent(cleanedQuery)}`);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showDropdown) {
      if (e.key === "ArrowDown") {
        setOpen(true);
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault();
      setOpen(false);
      setActiveIndex(-1);
      onMobileClose?.();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (flatOptions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % flatOptions.length);
      }
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (flatOptions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? flatOptions.length - 1 : prev - 1));
      }
    }
  };

  const optionIndexById = useMemo(() => {
    const map = new Map<string, number>();
    flatOptions.forEach((o, i) => map.set(o.id, i));
    return map;
  }, [flatOptions]);

  const activeDescendantId =
    activeIndex >= 0 && flatOptions[activeIndex] ? flatOptions[activeIndex]!.id : undefined;

  const hasResults = results.kits.length > 0 || results.products.length > 0 || results.suggestions.length > 0;

  return (
    <div ref={containerRef} className={cn("relative w-full", variant === "hero" && "max-w-2xl")}>
      <form
        onSubmit={handleSubmit}
        role="search"
        className={cn(
          "flex items-center gap-2 transition-colors",
          variant === "hero"
            ? "rounded-2xl border border-border bg-surface p-2 shadow-lg focus-within:border-primary"
            : "relative"
        )}
      >
        <Search
          className={cn(
            "pointer-events-none shrink-0 text-muted",
            variant === "hero" ? "ml-2 h-5 w-5" : "absolute left-3 h-4 w-4"
          )}
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={showDropdown}
          aria-controls={listboxId}
          aria-activedescendant={activeDescendantId}
          aria-autocomplete="list"
          aria-label="Search components and kits"
          value={query}
          maxLength={SEARCH_CONFIG.maxQueryLength}
          onFocus={() => {
            setOpen(true);
            void loadSearchIndex().catch(() => {});
          }}
          onChange={(e) => handleQueryChange(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className={cn(
            "w-full text-sm text-text placeholder:text-muted focus:outline-none",
            variant === "hero"
              ? "h-10 flex-1 bg-transparent px-2"
              : "h-10 rounded-xl border border-border bg-surface pl-9 pr-9 focus-visible:ring-2 focus-visible:ring-primary"
          )}
        />
        {query && variant !== "hero" && (
          <button
            type="button"
            onClick={() => {
              handleQueryChange("");
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="absolute right-2.5 flex h-6 w-6 items-center justify-center rounded-md text-muted hover:text-text"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
        {variant === "hero" && (
          <button
            type="submit"
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-fg hover:brightness-110 transition"
          >
            <Sparkles className="h-4 w-4" />
            Search
          </button>
        )}
      </form>

      {showDropdown && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Search results"
          className={cn(
            "z-50 overflow-y-auto border border-border bg-surface shadow-2xl",
            variant === "mobile-overlay"
              ? "mt-3 max-h-[calc(100vh-110px)] rounded-2xl"
              : "absolute left-0 right-0 top-full mt-2 max-h-[75vh] rounded-2xl"
          )}
        >
          {/* Empty query -> Recent searches */}
          {!cleanedQuery && (
            <div className="p-3 space-y-2">
              {recent.length > 0 ? (
                <>
                  <div className="flex items-center justify-between px-2 text-xs font-medium text-muted">
                    <span className="flex items-center gap-1.5">
                      <History className="h-3.5 w-3.5" />
                      Recent searches
                    </span>
                    <button
                      type="button"
                      onClick={() => clearRecentSearches()}
                      className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-danger"
                    >
                      <Trash2 className="h-3 w-3" />
                      Clear
                    </button>
                  </div>
                  <div className="space-y-0.5">
                    {recent.map((r, i) => {
                      const optId = `${listboxId}-recent-${i}`;
                      const isActive = activeIndex === optionIndexById.get(optId);
                      return (
                        <button
                          key={r}
                          id={optId}
                          role="option"
                          aria-selected={isActive}
                          type="button"
                          onClick={() => navigateTo(`/search?q=${encodeURIComponent(r)}`, r)}
                          className={cn(
                            "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm transition-colors",
                            isActive ? "bg-surface-2 text-primary" : "hover:bg-surface-2"
                          )}
                        >
                          <span className="flex items-center gap-2">
                            <History className="h-3.5 w-3.5 text-muted" />
                            {r}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 text-muted" />
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <p className="px-2 py-3 text-xs text-muted">
                  Try searching for <span className="text-text font-medium">&quot;drone&quot;</span>,{" "}
                  <span className="text-text font-medium">&quot;arduno uno&quot;</span>, or{" "}
                  <span className="text-text font-medium">&quot;detect obstacles&quot;</span>.
                </p>
              )}
            </div>
          )}

          {/* Loading skeleton */}
          {cleanedQuery && loadingIndex && !hasResults && (
            <div className="p-3 space-y-2" aria-busy="true">
              <div className="h-12 rounded-xl bg-surface-2 animate-pulse" />
              <div className="h-12 rounded-xl bg-surface-2 animate-pulse" />
              <div className="h-12 rounded-xl bg-surface-2 animate-pulse" />
            </div>
          )}

          {/* Results */}
          {cleanedQuery && hasResults && (
            <div className="divide-y divide-border/70">
              {/* Honest message banner */}
              {(results.wasCorrected || results.stepUsed === 3 || results.stepUsed === 4) && (
                <div
                  aria-live="polite"
                  className="flex flex-wrap items-center justify-between gap-2 bg-surface-2/60 px-3.5 py-2 text-xs"
                >
                  {results.stepUsed === 1 && results.wasCorrected && results.correctedQuery && (
                    <>
                      <span>
                        {results.confidenceLevel === "medium" ? "Did you mean " : "Showing results for "}
                        <strong className="font-semibold text-primary">{results.correctedQuery}</strong>
                        {results.confidenceLevel === "medium" ? "?" : ""}
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateTo(`/search?q=${encodeURIComponent(cleanedQuery)}&exact=1`, cleanedQuery)}
                        className="text-[11px] text-muted underline hover:text-text"
                      >
                        Search instead for &apos;{cleanedQuery}&apos;
                      </button>
                    </>
                  )}
                  {results.stepUsed === 2 && results.correctedQuery && (
                    <>
                      <span>
                        Showing results for{" "}
                        <strong className="font-semibold text-primary">{results.correctedQuery}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => navigateTo(`/search?q=${encodeURIComponent(cleanedQuery)}&exact=1`, cleanedQuery)}
                        className="text-[11px] text-muted underline hover:text-text"
                      >
                        Search instead for &apos;{cleanedQuery}&apos;
                      </button>
                    </>
                  )}
                  {results.stepUsed === 3 && results.prefixUsed && (
                    <span>
                      No exact match. Showing results that start with{" "}
                      <strong className="font-semibold text-primary">{results.prefixUsed}</strong>.
                    </span>
                  )}
                  {results.stepUsed === 4 && (
                    <span>
                      We couldn&apos;t find a match, but these kits are a great place to start.
                    </span>
                  )}
                </div>
              )}

              {/* Section 1: Complete Kits */}
              {results.kits.length > 0 && (
                <div className="p-2.5">
                  <div className="mb-1.5 flex items-center justify-between px-2 text-[11px] font-semibold uppercase tracking-wider text-primary">
                    <span className="flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5" />
                      Complete Kits
                    </span>
                    <span className="text-muted font-normal normal-case">
                      {results.totalKits} matching
                    </span>
                  </div>
                  <div className="space-y-1">
                    {results.kits.map((kit, i) => {
                      const optId = `${listboxId}-kit-${i}`;
                      const isActive = activeIndex === optionIndexById.get(optId);
                      return (
                        <DropdownKitRow
                          key={kit.id}
                          id={optId}
                          kit={kit}
                          query={cleanedQuery}
                          isActive={isActive}
                          onSelect={() => navigateTo(`/kits/${kit.slug}`, cleanedQuery)}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Section 2: Suggested Searches / Categories */}
              {results.suggestions.length > 0 && (
                <div className="p-2.5">
                  <div className="mb-1 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Suggested
                  </div>
                  <div className="flex flex-wrap gap-1.5 px-1">
                    {results.suggestions.map((sug, i) => {
                      const optId = `${listboxId}-sug-${i}`;
                      const isActive = activeIndex === optionIndexById.get(optId);
                      const href = sug.categorySlug
                        ? `/categories/${sug.categorySlug}`
                        : `/search?q=${encodeURIComponent(sug.query)}`;
                      return (
                        <button
                          key={optId}
                          id={optId}
                          role="option"
                          aria-selected={isActive}
                          type="button"
                          onClick={() => navigateTo(href, sug.query)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs transition-colors",
                            isActive
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-border bg-bg text-muted hover:border-primary/60 hover:text-text"
                          )}
                        >
                          <Tag className="h-3 w-3" />
                          {sug.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Section 3: Products */}
              {results.products.length > 0 && (
                <div className="p-2.5">
                  <div className="mb-1.5 flex items-center justify-between px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <span>Components &amp; Parts</span>
                    <span className="font-normal normal-case">
                      {results.totalProducts} matching
                    </span>
                  </div>
                  <div className="space-y-1">
                    {results.products.map((prod, i) => {
                      const optId = `${listboxId}-prod-${i}`;
                      const isActive = activeIndex === optionIndexById.get(optId);
                      return (
                        <DropdownProductRow
                          key={prod.id}
                          id={optId}
                          product={prod}
                          query={cleanedQuery}
                          isActive={isActive}
                          onSelect={() => navigateTo(`/products/${prod.slug}`, cleanedQuery)}
                        />
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Footer: View all results */}
              <div className="p-2 bg-bg/60">
                <button
                  id={`${listboxId}-view-all`}
                  role="option"
                  aria-selected={
                    activeIndex === optionIndexById.get(`${listboxId}-view-all`)
                  }
                  type="button"
                  onClick={() =>
                    navigateTo(
                      `/search?q=${encodeURIComponent(cleanedQuery)}`,
                      cleanedQuery
                    )
                  }
                  className={cn(
                    "flex w-full items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                    activeIndex === optionIndexById.get(`${listboxId}-view-all`)
                      ? "bg-primary/15 text-primary"
                      : "text-primary hover:bg-surface-2"
                  )}
                >
                  <span>View all results for &quot;{cleanedQuery}&quot;</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Empty State */}
          {cleanedQuery && !loadingIndex && !hasResults && (
            <div className="p-5 text-center space-y-3">
              <p className="text-sm font-medium text-text">
                No exact parts or kits found for &quot;{cleanedQuery}&quot;
              </p>
              <p className="text-xs text-muted">
                Try a different keyword or let InnovativeyoU AI recommend compatible parts.
              </p>
              <Link
                id={`${listboxId}-ai`}
                role="option"
                aria-selected={activeIndex === optionIndexById.get(`${listboxId}-ai`)}
                href={`/assistant?prompt=${encodeURIComponent(cleanedQuery)}`}
                onClick={() => {
                  setOpen(false);
                  onMobileClose?.();
                }}
                className={cn(
                  "inline-flex items-center gap-2 rounded-xl bg-ai px-4 py-2 text-xs font-semibold text-ai-fg hover:brightness-110 transition",
                  activeIndex === optionIndexById.get(`${listboxId}-ai`) &&
                    "ring-2 ring-primary"
                )}
              >
                <Sparkles className="h-3.5 w-3.5" />
                Ask InnovativeyoU AI about &quot;{cleanedQuery}&quot;
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function DropdownKitRow({
  id,
  kit,
  query,
  isActive,
  onSelect,
}: {
  id: string;
  kit: SearchIndexItem;
  query: string;
  isActive: boolean;
  onSelect: () => void;
}) {
  const isShopLive = useIsShopLive();
  return (
    <button
      id={id}
      role="option"
      aria-selected={isActive}
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
        isActive ? "bg-surface-2 ring-1 ring-primary/50" : "hover:bg-surface-2"
      )}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-bg">
        {kit.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={kit.imageUrl} alt={kit.name} className="h-full w-full object-cover" />
        ) : (
          <Layers className="h-5 w-5 text-primary" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-sm font-semibold text-text">
            <HighlightedText text={kit.name} query={query} />
          </span>
          {kit.badges?.[0] && (
            <Badge variant="accent" className="text-[10px] px-1.5 py-0">
              {kit.badges[0].label}
            </Badge>
          )}
          {kit.performanceTier && (
            <Badge variant="primary" className="text-[10px] px-1.5 py-0 capitalize">
              {kit.performanceTier}
            </Badge>
          )}
          {kit.sizeClass && kit.sizeClass !== "any" && (
            <Badge variant="muted" className="text-[10px] px-1.5 py-0 capitalize">
              {kit.sizeClass}
            </Badge>
          )}
        </div>
        <p className="truncate text-xs text-muted">
          {kit.itemCount ?? 0} parts &bull;{" "}
          {kit.availability === "coming_soon" || kit.pricePaise <= 0
            ? "Coming soon"
            : kit.availability === "partial"
              ? "Partial stock"
              : "Ready to ship"}
        </p>
      </div>
      <div className="text-right shrink-0">
        {!isShopLive || kit.availability === "coming_soon" || kit.pricePaise <= 0 ? (
          <div className="text-xs font-semibold text-warning">Coming soon</div>
        ) : (
          <>
            <div className="font-mono text-sm font-bold text-text">
              {formatINR(kit.pricePaise)}
            </div>
            {kit.discountPercent ? (
              <div className="text-[10px] font-medium text-accent">
                Save {kit.discountPercent}%
              </div>
            ) : null}
          </>
        )}
      </div>
    </button>
  );
}

function DropdownProductRow({
  id,
  product,
  query,
  isActive,
  onSelect,
}: {
  id: string;
  product: SearchIndexItem;
  query: string;
  isActive: boolean;
  onSelect: () => void;
}) {
  const isShopLive = useIsShopLive();
  return (
    <button
      id={id}
      role="option"
      aria-selected={isActive}
      type="button"
      onClick={onSelect}
      className={cn(
        "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition-colors",
        isActive ? "bg-surface-2 ring-1 ring-primary/50" : "hover:bg-surface-2"
      )}
    >
      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-bg">
        {product.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.imageUrl} alt={product.name} className="h-full w-full object-cover" />
        ) : (
          <Cpu className="h-5 w-5 text-muted" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium text-text">
          <HighlightedText text={product.name} query={query} />
        </div>
        <div className="flex items-center gap-2 text-xs text-muted">
          <span>{product.brand}</span>
          <span>&bull;</span>
          {isShopLive ? (
            <span className={product.inStock ? "text-success" : "text-danger"}>
              {product.inStock ? "In Stock" : "Out of Stock"}
            </span>
          ) : (
            <span className="text-warning">Coming soon</span>
          )}
        </div>
      </div>
      <div className="font-mono text-sm font-semibold text-text shrink-0">
        {isShopLive ? (
          formatINR(product.pricePaise)
        ) : (
          <span className="text-xs font-semibold text-warning">Coming soon</span>
        )}
      </div>
    </button>
  );
}
