"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Search,
  Sparkles,
  History,
  ArrowRight,
  Cpu,
  ShoppingCart,
  Trash2,
  Wrench,
  Compass,
} from "lucide-react";
import type { KitBadgeKey } from "@/types/domain";
import {
  FALLBACK_CATEGORY_TILES,
  FALLBACK_PROJECT_SHORTCUTS,
  SEARCH_CONFIG,
  sanitizeSearchQuery,
} from "@/lib/search/config";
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
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { AddToPartsListButton } from "@/components/shop/add-to-parts-list-button";
import { useCartStore } from "@/stores/cart-store";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { KitsSection } from "./kits-section";

interface SearchClientIntent {
  intent: "product" | "kit" | "category" | "question" | "unknown";
  correctedQuery: string;
  keywords?: string[];
  projectType?: string;
  category?: string;
  budgetMaxInr?: number;
  confidence?: number;
}

export function SearchClient({
  initialQuery,
  initialExact = false,
  initialKits,
  initialProducts,
  initialIntent,
  matchedIntentLabel,
  initialStepUsed = 1,
  initialCorrectedQuery = null,
  initialWasCorrected = false,
  initialConfidenceLevel = "exact",
  initialPrefixUsed = null,
  initialIsFallback = false,
}: {
  initialQuery: string;
  initialExact?: boolean;
  initialKits: SearchIndexItem[];
  initialProducts: SearchIndexItem[];
  initialIntent: SearchClientIntent | null;
  matchedIntentLabel: string | null;
  initialStepUsed?: 1 | 2 | 3 | 4;
  initialCorrectedQuery?: string | null;
  initialWasCorrected?: boolean;
  initialConfidenceLevel?: "exact" | "high" | "medium" | "low";
  initialPrefixUsed?: string | null;
  initialIsFallback?: boolean;
}) {
  const [input, setInput] = useState(initialQuery);
  const [bypassTypo, setBypassTypo] = useState(initialExact);
  const [kits, setKits] = useState<SearchIndexItem[]>(initialKits);
  const [products, setProducts] = useState<SearchIndexItem[]>(initialProducts);
  const [intentState, setIntentState] = useState<SearchClientIntent | null>(initialIntent);
  const [intentLabel, setIntentLabel] = useState<string | null>(matchedIntentLabel);
  const [matchedSuperlativeBadge, setMatchedSuperlativeBadge] = useState<KitBadgeKey | null>(null);
  const [stepUsed, setStepUsed] = useState<1 | 2 | 3 | 4>(initialStepUsed);
  const [correctedQuery, setCorrectedQuery] = useState<string | null>(initialCorrectedQuery);
  const [wasCorrected, setWasCorrected] = useState(initialWasCorrected);
  const [confidenceLevel, setConfidenceLevel] = useState<"exact" | "high" | "medium" | "low">(
    initialConfidenceLevel
  );
  const [prefixUsed, setPrefixUsed] = useState<string | null>(initialPrefixUsed);
  const [isFallback, setIsFallback] = useState(initialIsFallback);
  const [needsStep2, setNeedsStep2] = useState(false);
  const [isInterpreting, setIsInterpreting] = useState(false);

  const isShopLive = useIsShopLive();
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const seqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const recent = useSyncExternalStore(
    subscribeRecentSearches,
    getRecentSearchesSnapshot,
    getRecentSearchesServerSnapshot
  );

  // Preload client index on mount & hydrate if initial results were empty
  useEffect(() => {
    loadSearchIndex()
      .then((state) => {
        if (initialKits.length === 0 && initialProducts.length === 0) {
          const res = runLocalSearch(state.engine, state.payload.items, initialQuery, {
            categories: state.payload.categories,
            synonyms: state.payload.synonyms,
            vocabulary: state.vocabulary,
            fallbackConfig: state.payload.fallbackConfig,
            kitLimit: SEARCH_CONFIG.pageLimits.kits,
            productLimit: SEARCH_CONFIG.pageLimits.products,
            bypassTypoCorrection: initialExact,
            fallbackOnEmpty: true,
          });
          setKits(res.kits);
          setProducts(res.products);
          setStepUsed(res.stepUsed);
          setCorrectedQuery(res.correctedQuery);
          setWasCorrected(res.wasCorrected);
          setConfidenceLevel(res.confidenceLevel);
          setPrefixUsed(res.prefixUsed);
          setIsFallback(res.isFallback);
          setNeedsStep2(res.needsStep2);
        }
      })
      .catch(() => {});
  }, [initialExact, initialKits.length, initialProducts.length, initialQuery]);

  // Save initial query to recent
  useEffect(() => {
    const trimmed = sanitizeSearchQuery(initialQuery);
    if (trimmed) addRecentSearch(trimmed);
  }, [initialQuery]);

  const applyLocalResults = useCallback(
    (
      cleaned: string,
      exactMode: boolean,
      state: NonNullable<ReturnType<typeof getCachedSearchState>>
    ) => {
      const res = runLocalSearch(state.engine, state.payload.items, cleaned, {
        categories: state.payload.categories,
        synonyms: state.payload.synonyms,
        vocabulary: state.vocabulary,
        fallbackConfig: state.payload.fallbackConfig,
        kitLimit: SEARCH_CONFIG.pageLimits.kits,
        productLimit: SEARCH_CONFIG.pageLimits.products,
        bypassTypoCorrection: exactMode,
        fallbackOnEmpty: true,
      });
      setKits(res.kits);
      setProducts(res.products);
      setIntentLabel(res.matchedIntentLabel);
      setMatchedSuperlativeBadge(res.matchedSuperlativeBadge ?? null);
      setStepUsed(res.stepUsed);
      setCorrectedQuery(res.correctedQuery);
      setWasCorrected(res.wasCorrected);
      setConfidenceLevel(res.confidenceLevel);
      setPrefixUsed(res.prefixUsed);
      setIsFallback(res.isFallback);
      setNeedsStep2(res.needsStep2 && !exactMode);
    },
    []
  );

  const triggerStep2Interpret = useCallback((cleaned: string, seq: number) => {
    if (cleaned.length < SEARCH_CONFIG.aiInterpretMinChars) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setIsInterpreting(true);

    fetch("/api/search/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: cleaned,
        kitLimit: SEARCH_CONFIG.pageLimits.kits,
        productLimit: SEARCH_CONFIG.pageLimits.products,
      }),
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || seq !== seqRef.current) return;
        setIsInterpreting(false);
        if (data.interpretation) {
          setIntentState(data.interpretation);
        }
        if (data.results) {
          setKits(data.results.kits ?? []);
          setProducts(data.results.products ?? []);
          setIntentLabel(data.results.matchedIntentLabel ?? null);
          setStepUsed(data.results.stepUsed ?? 4);
          setCorrectedQuery(data.results.correctedQuery ?? null);
          setWasCorrected(Boolean(data.results.wasCorrected));
          setConfidenceLevel(data.results.confidenceLevel ?? "low");
          setPrefixUsed(data.results.prefixUsed ?? null);
          setIsFallback(Boolean(data.results.isFallback));
          setNeedsStep2(false);
        }
      })
      .catch(() => {
        if (seq === seqRef.current) setIsInterpreting(false);
      });
  }, []);

  // Live search as user types + URL replaceState
  const handleInputChange = (val: string, exactMode = false) => {
    setInput(val);
    setBypassTypo(exactMode);
    setIntentState(null);
    const cleaned = sanitizeSearchQuery(val);

    if (typeof window !== "undefined") {
      const params = new URLSearchParams();
      if (cleaned) params.set("q", cleaned);
      if (exactMode) params.set("exact", "1");
      const qs = params.toString();
      window.history.replaceState(null, "", qs ? `/search?${qs}` : "/search");
    }

    const seq = ++seqRef.current;
    const cached = getCachedSearchState();

    if (cached) {
      applyLocalResults(cleaned, exactMode, cached);
      return;
    }

    loadSearchIndex()
      .then((state) => {
        if (seq !== seqRef.current) return;
        applyLocalResults(cleaned, exactMode, state);
      })
      .catch(() => {});
  };

  // Debounced Step 2 AI interpret (~600ms, >= 4 chars) only when Step 1 was below low confidence
  useEffect(() => {
    const cleaned = sanitizeSearchQuery(input);
    if (!needsStep2 || bypassTypo || cleaned.length < SEARCH_CONFIG.aiInterpretMinChars) {
      return;
    }
    const seq = seqRef.current;
    const timer = setTimeout(() => {
      triggerStep2Interpret(cleaned, seq);
    }, SEARCH_CONFIG.aiInterpretDebounceMs);
    return () => clearTimeout(timer);
  }, [input, needsStep2, bypassTypo, triggerStep2Interpret]);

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
          correctedQuery,
          stepUsed,
          resultsCount: kits.length + products.length,
          action: "search_page_settle",
        }),
      }).catch(() => {});
    }, SEARCH_CONFIG.analyticsSettleMs);
    return () => clearTimeout(timer);
  }, [input, correctedQuery, stepUsed, kits.length, products.length]);

  const cleanedInput = sanitizeSearchQuery(input);

  const logClick = (item: SearchIndexItem) => {
    if (!cleanedInput) return;
    fetch("/api/search/log", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: cleanedInput,
        correctedQuery,
        stepUsed,
        resultsCount: kits.length + products.length,
        clickedItemId: item.entityId,
        clickedItemName: item.name,
        action: "click",
      }),
    }).catch(() => {});
  };

  const renderHonestBanner = () => {
    if (!cleanedInput) return null;

    if (stepUsed === 1 && wasCorrected && correctedQuery && confidenceLevel === "high") {
      return (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/5 px-4 py-2.5 text-sm">
          <p className="text-text">
            Showing results for <strong className="font-semibold text-primary">{correctedQuery}</strong>
          </p>
          <button
            type="button"
            onClick={() => handleInputChange(cleanedInput, true)}
            className="text-xs text-muted underline hover:text-text"
          >
            Search instead for &apos;{cleanedInput}&apos;
          </button>
        </div>
      );
    }

    if (stepUsed === 1 && wasCorrected && correctedQuery && confidenceLevel === "medium") {
      return (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-accent/30 bg-accent/10 px-4 py-2.5 text-sm">
          <p className="text-text">
            Did you mean <strong className="font-semibold text-accent">{correctedQuery}</strong>?
          </p>
          <button
            type="button"
            onClick={() => handleInputChange(cleanedInput, true)}
            className="text-xs text-muted underline hover:text-text"
          >
            Search instead for &apos;{cleanedInput}&apos;
          </button>
        </div>
      );
    }

    if (stepUsed === 2 && correctedQuery) {
      return (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/5 px-4 py-2.5 text-sm">
          <p className="text-text">
            Showing results for <strong className="font-semibold text-primary">{correctedQuery}</strong>
          </p>
          <div className="flex items-center gap-3">
            {intentState?.intent === "question" && (
              <Link href={`/assistant?prompt=${encodeURIComponent(cleanedInput)}`}>
                <Button size="sm" variant="ai">
                  <Sparkles className="h-3.5 w-3.5" />
                  Ask InnovativeyoU AI
                </Button>
              </Link>
            )}
            <button
              type="button"
              onClick={() => handleInputChange(cleanedInput, true)}
              className="text-xs text-muted underline hover:text-text"
            >
              Search instead for &apos;{cleanedInput}&apos;
            </button>
          </div>
        </div>
      );
    }

    if (stepUsed === 3 && prefixUsed) {
      return (
        <div className="rounded-xl border border-border bg-surface px-4 py-2.5 text-sm text-text">
          No exact match. Showing results that start with{" "}
          <strong className="font-semibold text-primary">{prefixUsed}</strong>.
        </div>
      );
    }

    if (stepUsed === 4 || isFallback) {
      return (
        <div className="rounded-2xl border border-border bg-surface p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="font-heading text-base font-semibold text-text">
                We couldn&apos;t find a match, but these kits are a great place to start.
              </p>
              <p className="text-xs text-muted mt-0.5">
                Explore popular beginner kits, pick a project category, or ask our AI assistant to design a kit.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/assistant?prompt=${encodeURIComponent(cleanedInput)}`}>
                <Button size="sm" variant="ai">
                  <Sparkles className="h-3.5 w-3.5" />
                  Ask InnovativeyoU AI
                </Button>
              </Link>
              <Link href="/kits/build">
                <Button size="sm" variant="outline">
                  <Wrench className="h-3.5 w-3.5" />
                  Build your own kit
                </Button>
              </Link>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted flex items-center gap-1.5">
              <Compass className="h-3.5 w-3.5" />
              Project shortcuts
            </p>
            <div className="flex flex-wrap gap-2">
              {FALLBACK_PROJECT_SHORTCUTS.map((sc) => (
                <button
                  key={sc.query}
                  type="button"
                  onClick={() => handleInputChange(sc.query)}
                  className="rounded-full border border-border bg-surface-2 px-3 py-1 text-xs font-medium text-text hover:border-primary hover:text-primary transition-colors"
                >
                  {sc.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
            {FALLBACK_CATEGORY_TILES.map((cat) => (
              <Link
                key={cat.slug}
                href={`/categories/${cat.slug}`}
                className="rounded-xl border border-border bg-surface-2 px-3 py-2 text-xs font-medium text-text hover:border-primary hover:text-primary transition-colors text-center"
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </div>
      );
    }

    return null;
  };

  const kitsHeading =
    stepUsed === 4 || !cleanedInput
      ? "Popular & beginner-friendly kits"
      : `Complete ${correctedQuery ?? prefixUsed ?? cleanedInput} kits`;

  return (
    <div className="space-y-8">
      <div className="mx-auto max-w-3xl">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (cleanedInput) {
              addRecentSearch(cleanedInput);
              if (needsStep2 && !bypassTypo) {
                triggerStep2Interpret(cleanedInput, ++seqRef.current);
              }
            }
          }}
          className="flex items-center gap-2 rounded-2xl border border-border bg-surface p-2 focus-within:border-primary"
          role="search"
        >
          <Search className="ml-2 h-5 w-5 text-muted" />
          <input
            type="search"
            value={input}
            maxLength={SEARCH_CONFIG.maxQueryLength}
            onChange={(e) => handleInputChange(e.target.value, false)}
            placeholder="Search kits, parts, typos ('dlone', 'arduno'), or intent ('detect obstacles')..."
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
                onClick={() => handleInputChange(r, false)}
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

      {/* Screen reader status & Honest Banner */}
      <div aria-live="polite" className="space-y-3">
        {isInterpreting && (
          <div className="h-10 w-full rounded-xl bg-surface animate-pulse" aria-hidden="true" />
        )}
        {renderHonestBanner()}
      </div>

      {/* Intent / Question Banner */}
      {(intentLabel || intentState?.intent === "question") && stepUsed !== 4 && (
        <div className="rounded-2xl border border-ai/30 bg-ai/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Sparkles className="h-5 w-5 text-ai shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-ai">
                {intentLabel ? `Intent match: ${intentLabel}` : "Need step-by-step build help?"}
              </p>
              <p className="text-text mt-0.5">
                {intentState?.intent === "question"
                  ? "Browse matching kits below or ask our AI assistant for wiring and part advice."
                  : "Matched relevant kits and components from our catalogue."}
              </p>
            </div>
          </div>
          <Link href={`/assistant?prompt=${encodeURIComponent(cleanedInput)}`}>
            <Button size="sm" variant="ai">
              Ask InnovativeyoU AI
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      )}

      {/* Section 1: Complete Kits FIRST (always shown when available, including Step 4 fallback) */}
      {kits.length > 0 && (
        <KitsSection
          heading={kitsHeading}
          kits={kits}
          matchedSuperlativeBadge={matchedSuperlativeBadge}
        />
      )}

      {/* Section 2: Components and Parts */}
      {products.length > 0 && (
        <section aria-labelledby="search-products-heading" className="space-y-4 border-t border-border pt-6">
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
              const canShowPrice = isShopLive && p.priceVerified === true && p.pricePaise > 0;
              const discount = canShowPrice
                ? calculateDiscountPercent(p.mrpPaise, p.pricePaise)
                : 0;
              return (
                <div
                  key={p.id}
                  className="group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 transition-all hover:border-primary/50"
                >
                  <Link
                    href={`/products/${p.slug}`}
                    onClick={() => logClick(p)}
                    className="block space-y-3"
                  >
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
                    {canShowPrice ? (
                      <>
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
                              gstRate: Number(p.gstRate ?? 18),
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
                      </>
                    ) : (
                      <div className="flex w-full items-center justify-between gap-2">
                        <Badge variant="warning">Coming soon</Badge>
                        <AddToPartsListButton
                          compact
                          label="Add to list"
                          item={{
                            productId: p.entityId,
                            slug: p.slug,
                            name: p.name,
                            sku: p.sku,
                            category: p.categoryName || null,
                            imageUrl: p.imageUrl,
                            specSummary: p.shortDescription || null,
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
