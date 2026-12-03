"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Search,
  Sparkles,
  History,
  ArrowRight,
  Layers,
  Cpu,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { SEARCH_CONFIG, sanitizeSearchQuery } from "@/lib/search/config";
import { runLocalSearch, type SearchIndexItem } from "@/lib/search/engine";
import { getCachedSearchState, loadSearchIndex } from "@/lib/search/client-cache";
import {
  addRecentSearch,
  clearRecentSearches,
  getRecentSearchesServerSnapshot,
  getRecentSearchesSnapshot,
  subscribeRecentSearches,
} from "@/lib/search/recent";
import { formatINR, calculateDiscountPercent } from "@/lib/utils/format";
import { useCartStore } from "@/stores/cart-store";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

const SIZE_ORDER: Record<string, number> = {
  micro: 1,
  small: 2,
  medium: 3,
  large: 4,
  any: 5,
};

const TIER_ORDER: Record<string, number> = {
  basic: 1,
  standard: 2,
  pro: 3,
};

export function SearchClient({
  initialQuery,
  initialKits,
  initialProducts,
  initialIntent,
  matchedIntentLabel,
}: {
  initialQuery: string;
  initialKits: SearchIndexItem[];
  initialProducts: SearchIndexItem[];
  initialIntent: {
    isIntentQuery: boolean;
    keywords: string[];
    categorySlug?: string | null;
    suggestion?: string | null;
  } | null;
  matchedIntentLabel: string | null;
}) {
  const [input, setInput] = useState(initialQuery);
  const [kits, setKits] = useState<SearchIndexItem[]>(initialKits);
  const [products, setProducts] = useState<SearchIndexItem[]>(initialProducts);
  const [intentLabel, setIntentLabel] = useState<string | null>(matchedIntentLabel);
  const [kitSizeFilter, setKitSizeFilter] = useState<string>("all");
  const [kitTierFilter, setKitTierFilter] = useState<string>("all");

  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const recent = useSyncExternalStore(
    subscribeRecentSearches,
    getRecentSearchesSnapshot,
    getRecentSearchesServerSnapshot
  );

  // Preload client index on mount
  useEffect(() => {
    void loadSearchIndex().catch(() => {});
  }, []);

  // Save initial query to recent
  useEffect(() => {
    const trimmed = sanitizeSearchQuery(initialQuery);
    if (trimmed) addRecentSearch(trimmed);
  }, [initialQuery]);

  // Live search as user types + URL replaceState
  const handleInputChange = (val: string) => {
    setInput(val);
    const cleaned = sanitizeSearchQuery(val);

    if (typeof window !== "undefined") {
      const url = cleaned
        ? `/search?q=${encodeURIComponent(cleaned)}`
        : "/search";
      window.history.replaceState(null, "", url);
    }

    if (!cleaned) {
      setKits([]);
      setProducts([]);
      setIntentLabel(null);
      return;
    }

    const seq = ++seqRef.current;
    const cached = getCachedSearchState();

    if (cached) {
      const res = runLocalSearch(cached.engine, cached.payload.items, cleaned, {
        categories: cached.payload.categories,
        synonyms: cached.payload.synonyms,
        kitLimit: SEARCH_CONFIG.pageLimits.kits,
        productLimit: SEARCH_CONFIG.pageLimits.products,
      });
      setKits(res.kits);
      setProducts(res.products);
      setIntentLabel(res.matchedIntentLabel);

      if (cleaned.length >= 3 && res.totalKits + res.totalProducts === 0) {
        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;
        fetch(`/api/search?q=${encodeURIComponent(cleaned)}`, {
          signal: controller.signal,
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (!data || seq !== seqRef.current) return;
            setKits(data.kits ?? []);
            setProducts(data.products ?? []);
            setIntentLabel(data.matchedIntentLabel ?? null);
          })
          .catch(() => {});
      }
      return;
    }

    loadSearchIndex()
      .then((state) => {
        if (seq !== seqRef.current) return;
        const res = runLocalSearch(state.engine, state.payload.items, cleaned, {
          categories: state.payload.categories,
          synonyms: state.payload.synonyms,
          kitLimit: SEARCH_CONFIG.pageLimits.kits,
          productLimit: SEARCH_CONFIG.pageLimits.products,
        });
        setKits(res.kits);
        setProducts(res.products);
        setIntentLabel(res.matchedIntentLabel);
      })
      .catch(() => {});
  };

  // Analytics: log settled queries on /search
  useEffect(() => {
    const cleaned = sanitizeSearchQuery(input);
    if (!cleaned) return;
    const timer = setTimeout(() => {
      fetch("/api/search/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: cleaned,
          resultsCount: kits.length + products.length,
          action: "search_page_settle",
        }),
      }).catch(() => {});
    }, SEARCH_CONFIG.analyticsSettleMs);
    return () => clearTimeout(timer);
  }, [input, kits.length, products.length]);

  const sortedAndFilteredKits = useMemo(() => {
    return kits
      .filter((k) => (kitSizeFilter === "all" ? true : k.sizeClass === kitSizeFilter))
      .filter((k) => (kitTierFilter === "all" ? true : k.performanceTier === kitTierFilter))
      .slice()
      .sort((a, b) => {
        const sA = SIZE_ORDER[a.sizeClass ?? "any"] ?? 9;
        const sB = SIZE_ORDER[b.sizeClass ?? "any"] ?? 9;
        if (sA !== sB) return sA - sB;
        const tA = TIER_ORDER[a.performanceTier ?? "standard"] ?? 9;
        const tB = TIER_ORDER[b.performanceTier ?? "standard"] ?? 9;
        if (tA !== tB) return tA - tB;
        return a.pricePaise - b.pricePaise;
      });
  }, [kits, kitSizeFilter, kitTierFilter]);

  const availableSizes = useMemo(() => {
    const set = new Set<string>();
    kits.forEach((k) => {
      if (k.sizeClass && k.sizeClass !== "any") set.add(k.sizeClass);
    });
    return Array.from(set).sort((a, b) => (SIZE_ORDER[a] ?? 9) - (SIZE_ORDER[b] ?? 9));
  }, [kits]);

  const availableTiers = useMemo(() => {
    const set = new Set<string>();
    kits.forEach((k) => {
      if (k.performanceTier) set.add(k.performanceTier);
    });
    return Array.from(set).sort((a, b) => (TIER_ORDER[a] ?? 9) - (TIER_ORDER[b] ?? 9));
  }, [kits]);

  const cleanedInput = sanitizeSearchQuery(input);

  return (
    <div className="space-y-8">
      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (cleanedInput) addRecentSearch(cleanedInput);
          }}
          className="flex items-center gap-2 rounded-2xl border border-border bg-surface p-2 focus-within:border-primary"
          role="search"
        >
          <Search className="ml-2 h-5 w-5 text-muted" />
          <input
            type="search"
            value={input}
            maxLength={SEARCH_CONFIG.maxQueryLength}
            onChange={(e) => handleInputChange(e.target.value)}
            placeholder="Search kits, parts, typos ('arduno uno'), or intent ('detect obstacles')..."
            aria-label="Search kits and components"
            className="h-10 flex-1 bg-transparent px-2 text-sm text-text placeholder:text-muted focus:outline-none"
          />
          <Button type="submit">Search</Button>
        </form>

        {recent.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted">
            <History className="h-3.5 w-3.5" />
            <span>Recent:</span>
            {recent.map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => handleInputChange(r)}
                className="rounded-full border border-border bg-surface px-2.5 py-0.5 hover:border-primary hover:text-primary transition-colors"
              >
                {r}
              </button>
            ))}
            <button
              type="button"
              onClick={() => clearRecentSearches()}
              className="inline-flex items-center gap-1 text-[11px] text-muted hover:text-danger ml-auto"
            >
              <Trash2 className="h-3 w-3" />
              Clear history
            </button>
          </div>
        )}
      </div>

      {/* Intent Banner */}
      {(initialIntent?.suggestion || intentLabel) && (
        <div className="rounded-2xl border border-ai/30 bg-ai/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Sparkles className="h-5 w-5 text-ai shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-ai">
                {intentLabel ? `Intent match: ${intentLabel}` : "AI Search Interpretation"}
              </p>
              {initialIntent?.suggestion && (
                <p className="text-text mt-0.5">{initialIntent.suggestion}</p>
              )}
            </div>
          </div>
          <Link href={`/assistant?prompt=${encodeURIComponent(cleanedInput)}`}>
            <Button size="sm" variant="ai">
              Ask AI for build advice
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Section 1: Complete Kits FIRST */}
      {cleanedInput && (kits.length > 0 || sortedAndFilteredKits.length > 0) && (
        <section aria-labelledby="search-kits-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="search-kits-heading" className="font-heading text-xl font-bold flex items-center gap-2">
                <Layers className="h-5 w-5 text-primary" />
                Complete kits for &quot;{cleanedInput}&quot;
              </h2>
              <p className="text-xs text-muted mt-0.5">
                Ready-to-build bundles with real catalogue parts. Sorted by size, tier &amp; price.
              </p>
            </div>

            {(availableSizes.length > 1 || availableTiers.length > 1) && (
              <div className="flex flex-wrap items-center gap-2">
                {availableSizes.length > 0 && (
                  <select
                    aria-label="Filter kits by size"
                    value={kitSizeFilter}
                    onChange={(e) => setKitSizeFilter(e.target.value)}
                    className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
                  >
                    <option value="all">All Sizes</option>
                    {availableSizes.map((s) => (
                      <option key={s} value={s} className="capitalize">
                        {s}
                      </option>
                    ))}
                  </select>
                )}
                {availableTiers.length > 0 && (
                  <select
                    aria-label="Filter kits by performance tier"
                    value={kitTierFilter}
                    onChange={(e) => setKitTierFilter(e.target.value)}
                    className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
                  >
                    <option value="all">All Tiers</option>
                    {availableTiers.map((t) => (
                      <option key={t} value={t} className="capitalize">
                        {t}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Horizontal scroll on mobile, grid on desktop */}
          <div className="flex gap-4 overflow-x-auto pb-2 sm:grid sm:grid-cols-2 lg:grid-cols-3 sm:overflow-visible">
            {sortedAndFilteredKits.map((kit) => (
              <Link
                key={kit.id}
                href={`/kits/${kit.slug}`}
                className="min-w-[270px] sm:min-w-0 group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 transition-all hover:border-primary/60 hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {kit.level && (
                      <Badge variant="primary" className="capitalize">
                        {kit.level}
                      </Badge>
                    )}
                    {kit.sizeClass && kit.sizeClass !== "any" && (
                      <Badge variant="muted" className="capitalize">
                        {kit.sizeClass}
                      </Badge>
                    )}
                    {kit.performanceTier && (
                      <Badge variant="accent" className="capitalize">
                        {kit.performanceTier}
                      </Badge>
                    )}
                    {kit.discountPercent ? (
                      <Badge variant="success">Save {kit.discountPercent}%</Badge>
                    ) : null}
                  </div>

                  <div>
                    <h3 className="font-heading text-base font-semibold text-text group-hover:text-primary transition-colors">
                      {kit.name}
                    </h3>
                    <p className="mt-1 text-xs text-muted line-clamp-2">
                      {kit.shortDescription}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
                  <div>
                    <span className="font-heading text-lg font-bold text-text">
                      {formatINR(kit.pricePaise)}
                    </span>
                    {kit.mrpPaise > kit.pricePaise && (
                      <span className="ml-2 text-xs text-muted line-through">
                        {formatINR(kit.mrpPaise)}
                      </span>
                    )}
                  </div>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-primary">
                    View Kit <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Section 2: Components and Parts */}
      {cleanedInput && products.length > 0 && (
        <section aria-labelledby="search-products-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 id="search-products-heading" className="font-heading text-xl font-bold">
              Components and parts ({products.length})
            </h2>
            <Link
              href="/categories"
              className="text-xs font-medium text-primary hover:underline"
            >
              Browse with full filters &rarr;
            </Link>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {products.map((p) => {
              const discount = calculateDiscountPercent(p.mrpPaise, p.pricePaise);
              return (
                <div
                  key={p.id}
                  className="group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 transition-all hover:border-primary/50"
                >
                  <Link href={`/products/${p.slug}`} className="block space-y-3">
                    <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
                      {p.imageUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      ) : (
                        <Cpu className="h-10 w-10 text-muted/60" />
                      )}
                      {discount > 0 && (
                        <Badge variant="accent" className="absolute left-2.5 top-2.5">
                          {discount}% OFF
                        </Badge>
                      )}
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-xs text-muted">
                        <span>{p.brand}</span>
                        <span className="font-mono text-[11px]">{p.sku}</span>
                      </div>
                      <h3 className="mt-1 font-heading text-base font-semibold text-text line-clamp-2 group-hover:text-primary">
                        {p.name}
                      </h3>
                      <p className="mt-1 text-xs text-muted line-clamp-2">
                        {p.shortDescription}
                      </p>
                    </div>
                  </Link>

                  <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
                    <div>
                      <span className="font-heading text-lg font-bold text-text">
                        {formatINR(p.pricePaise)}
                      </span>
                      <div className="text-[11px]">
                        {p.inStock ? (
                          <span className="text-success">In Stock</span>
                        ) : (
                          <span className="text-danger">Out of Stock</span>
                        )}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={!p.inStock}
                      onClick={() => {
                        addItem({
                          productId: p.entityId,
                          slug: p.slug,
                          name: p.name,
                          sku: p.sku,
                          pricePaise: p.pricePaise,
                          mrpPaise: p.mrpPaise,
                          gstRate: 18,
                          imageUrl: p.imageUrl,
                          stockQty: p.stockQty,
                        });
                        toast("Added to cart", { description: p.name, type: "success" });
                        setDrawerOpen(true);
                      }}
                    >
                      <ShoppingCart className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Empty State */}
      {cleanedInput && kits.length === 0 && products.length === 0 && (
        <div className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3">
          <p className="font-heading text-lg font-semibold">
            No kits or components matched &quot;{cleanedInput}&quot;
          </p>
          <p className="text-sm text-muted">
            Try searching by part number (e.g. HC-SR04, L298N, ESP32) or ask our AI assistant to build a kit for your idea.
          </p>
          <Link href={`/assistant?prompt=${encodeURIComponent(cleanedInput)}`} className="inline-block">
            <Button variant="ai">
              <Sparkles className="h-4 w-4" />
              Ask InnovativeyoU AI
            </Button>
          </Link>
        </div>
      )}
    </div>
  );
}
