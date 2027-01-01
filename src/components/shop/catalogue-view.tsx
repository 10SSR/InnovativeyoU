"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { SlidersHorizontal, X, Cpu, ShoppingCart, Sparkles, Bookmark } from "lucide-react";
import type { Category, Product } from "@/types/domain";
import type { SearchIndexItem } from "@/lib/search/engine";
import { loadSearchIndex } from "@/lib/search/client-cache";
import {
  DEFAULT_FILTERS,
  computeFacets,
  matchesFilters,
  parseFiltersFromParams,
  serializeFiltersToParams,
  sortItems,
  type FilterSort,
  type FilterState,
} from "@/lib/search/filters";
import { calculateDiscountPercent } from "@/lib/utils/format";
import { getDisplayPrice } from "@/lib/shop-mode";
import { useShopMode } from "@/components/shop/shop-mode-provider";
import { ComingSoonBanner } from "@/components/shop/coming-soon-banner";
import { AddToPartsListButton } from "@/components/shop/add-to-parts-list-button";
import { useCartStore } from "@/stores/cart-store";
import { toast } from "@/components/ui/toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AmazonFilterSidebar } from "./amazon-filter-sidebar";
import { ProductCard } from "./product-card";
import { KitsSection } from "./kits-section";

function productToIndexItem(p: Product, catSlug?: string): SearchIndexItem {
  const elec = p.product_electrical ?? null;
  const attrs = p.attributes ?? null;
  return {
    id: `product:${p.id}`,
    entityId: p.id,
    type: "product",
    slug: p.slug,
    name: p.name,
    brand: p.brand,
    sku: p.sku,
    categorySlug: p.categories?.slug ?? catSlug ?? "",
    categoryName: p.categories?.name ?? "",
    tags: p.tags ?? [],
    tagsText: (p.tags ?? []).join(" "),
    shortDescription: p.short_description ?? "",
    pricePaise: p.price_paise,
    mrpPaise: p.mrp_paise,
    stockQty: p.stock_qty,
    inStock: p.stock_qty > 0,
    imageUrl: p.product_images?.[0]?.url ?? null,
    ratingAvg: p.rating_avg ?? 0,
    ratingCount: p.rating_count ?? 0,
    popularityScore: p.popularity_score ?? p.stock_qty,
    createdAt: p.created_at ?? "",
    sizeClass: attrs?.size_class ?? undefined,
    componentRole: elec?.component_role ?? null,
    voltageMin: elec?.operating_voltage_min ?? null,
    voltageMax: elec?.operating_voltage_max ?? null,
    logicLevelV: elec?.logic_level_v ?? null,
    interfaces: elec?.interfaces ?? [],
    electricalVerified: elec?.verification_status ?? null,
    weightG: attrs?.weight_g ?? null,
    attributes: attrs,
  };
}

export function CatalogueView({
  title,
  description,
  categories,
  activeCategorySlug,
  products,
  searchParams,
}: {
  title: string;
  description?: string | null;
  categories: Category[];
  activeCategorySlug?: string;
  products: Product[];
  total?: number;
  searchParams: Record<string, string | undefined>;
}) {
  const shopMode = useShopMode();
  const isLive = shopMode === "live";
  const [indexItems, setIndexItems] = useState<SearchIndexItem[] | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [nlPrompt, setNlPrompt] = useState("");
  const [applyingNl, setApplyingNl] = useState(false);
  const [savingFilter, setSavingFilter] = useState(false);

  const [filters, setFilters] = useState<FilterState>(() => {
    const sp = new URLSearchParams();
    Object.entries(searchParams).forEach(([k, v]) => {
      if (v !== undefined) sp.set(k, v);
    });
    const parsed = parseFiltersFromParams(sp);
    return {
      ...parsed,
      categorySlug: activeCategorySlug,
    };
  });

  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  useEffect(() => {
    let active = true;
    loadSearchIndex()
      .then((state) => {
        if (active) setIndexItems(state.payload.items);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const updateFilters = (next: FilterState) => {
    setFilters(next);
    if (typeof window !== "undefined") {
      const base = activeCategorySlug ? `/categories/${activeCategorySlug}` : "/categories";
      const sp = serializeFiltersToParams({ ...next, categorySlug: undefined });
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${base}?${qs}` : base);
    }
  };

  // Base pool: either full loaded index or SSR fallback
  const baseProductPool = useMemo(() => {
    if (indexItems) {
      return indexItems.filter(
        (i) => i.type === "product" && (!activeCategorySlug || i.categorySlug === activeCategorySlug)
      );
    }
    return products.map((p) => productToIndexItem(p, activeCategorySlug));
  }, [indexItems, products, activeCategorySlug]);

  const matchingKits = useMemo(() => {
    if (!indexItems) return [];
    const kits = indexItems.filter((i) => i.type === "kit");
    if (!activeCategorySlug) return kits;
    const slugHead = activeCategorySlug.split("-")[0] ?? activeCategorySlug;
    return kits.filter(
      (k) =>
        k.tags.some((t) => activeCategorySlug.includes(t) || t.includes(slugHead)) ||
        (activeCategorySlug === "drone-parts" && k.projectType === "drone") ||
        (activeCategorySlug === "motors" && (k.projectType === "robot" || k.projectType === "rc-car")) ||
        (activeCategorySlug === "sensors" && (k.projectType === "student-project" || k.projectType === "iot")) ||
        (activeCategorySlug === "power-batteries" && k.projectType === "solar")
    );
  }, [indexItems, activeCategorySlug]);

  const facets = useMemo(
    () => computeFacets(baseProductPool, filters),
    [baseProductPool, filters]
  );

  const filteredProducts = useMemo(() => {
    const matched = baseProductPool.filter((item) => matchesFilters(item, filters));
    return sortItems(matched, filters.sort);
  }, [baseProductPool, filters]);

  const handleApplyNlFilter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nlPrompt.trim()) return;
    setApplyingNl(true);
    try {
      const res = await fetch("/api/search/nl-filter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: nlPrompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const f = data.filters ?? {};
      const nextMaxPrice = isLive ? (f.maxPricePaise ?? filters.maxPricePaise) : filters.maxPricePaise;
      const hasAnyFilter = Boolean(
        (isLive && f.maxPricePaise) ||
          f.compatibleWith ||
          (Array.isArray(f.sizeClasses) && f.sizeClasses.length > 0) ||
          f.noSolderingOnly ||
          f.beginnerFriendlyOnly
      );

      if (!hasAnyFilter) {
        toast("No matching filters found", {
          description: `Could not map "${nlPrompt.trim()}" to catalogue filters. Try board name (ESP32), size (small), or beginner/no-solder.`,
          type: "info",
        });
        return;
      }

      const nextFilters = {
        ...filters,
        maxPricePaise: nextMaxPrice,
        compatibleWith: f.compatibleWith ?? filters.compatibleWith,
        sizeClasses: f.sizeClasses?.length ? f.sizeClasses : filters.sizeClasses,
        noSolderingOnly: f.noSolderingOnly ?? filters.noSolderingOnly,
        beginnerFriendlyOnly: f.beginnerFriendlyOnly ?? filters.beginnerFriendlyOnly,
      };
      updateFilters(nextFilters);
      const nextCount = baseProductPool.filter((item) => matchesFilters(item, nextFilters)).length;
      if (nextCount === 0) {
        toast("AI filter matched 0 components", {
          description: "Try loosening your request or clearing a filter chip.",
          type: "info",
        });
      } else {
        toast(`AI filters applied (${nextCount} match${nextCount === 1 ? "" : "es"})`, {
          type: "success",
        });
      }
    } catch {
      toast("Could not parse filter request", { type: "error" });
    } finally {
      setApplyingNl(false);
    }
  };

  const handleSavePreset = async () => {
    setSavingFilter(true);
    try {
      const sp = serializeFiltersToParams({ ...filters, categorySlug: undefined });
      const res = await fetch("/api/filters/saved", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${title} (${filteredProducts.length} items)`,
          queryString: sp.toString(),
          path: activeCategorySlug ? `/categories/${activeCategorySlug}` : "/categories",
        }),
      });
      if (res.status === 401) {
        toast("Sign in to save filter presets", { type: "info" });
        return;
      }
      if (!res.ok) throw new Error("Failed");
      toast("Filter preset saved to your account!", { type: "success" });
    } catch {
      toast("Could not save filter preset", { type: "error" });
    } finally {
      setSavingFilter(false);
    }
  };

  // Active filter chips
  const activeChips = useMemo(() => {
    const chips: { key: string; label: string; onRemove: () => void }[] = [];
    if (!filters.inStockOnly) {
      chips.push({
        key: "outOfStock",
        label: "Include Out of Stock",
        onRemove: () => updateFilters({ ...filters, inStockOnly: true }),
      });
    }
    if (isLive && (filters.minPricePaise !== undefined || filters.maxPricePaise !== undefined)) {
      const min = filters.minPricePaise ? `₹${Math.round(filters.minPricePaise / 100)}` : "₹0";
      const max = filters.maxPricePaise ? `₹${Math.round(filters.maxPricePaise / 100)}` : "Any";
      chips.push({
        key: "price",
        label: `Price: ${min} – ${max}`,
        onRemove: () =>
          updateFilters({ ...filters, minPricePaise: undefined, maxPricePaise: undefined }),
      });
    }
    if (filters.compatibleWith) {
      chips.push({
        key: "compat",
        label: `Compatible: ${filters.compatibleWith}`,
        onRemove: () => updateFilters({ ...filters, compatibleWith: undefined }),
      });
    }
    for (const b of filters.brands) {
      chips.push({
        key: `brand-${b}`,
        label: `Brand: ${b}`,
        onRemove: () =>
          updateFilters({ ...filters, brands: filters.brands.filter((x) => x !== b) }),
      });
    }
    for (const sc of filters.sizeClasses) {
      chips.push({
        key: `size-${sc}`,
        label: `Size: ${sc}`,
        onRemove: () =>
          updateFilters({
            ...filters,
            sizeClasses: filters.sizeClasses.filter((x) => x !== sc),
          }),
      });
    }
    for (const v of filters.voltages) {
      chips.push({
        key: `v-${v}`,
        label: `${v}V`,
        onRemove: () =>
          updateFilters({ ...filters, voltages: filters.voltages.filter((x) => x !== v) }),
      });
    }
    for (const ifc of filters.interfaces) {
      chips.push({
        key: `ifc-${ifc}`,
        label: ifc,
        onRemove: () =>
          updateFilters({
            ...filters,
            interfaces: filters.interfaces.filter((x) => x !== ifc),
          }),
      });
    }
    if (filters.onSaleOnly) {
      chips.push({
        key: "sale",
        label: "On Sale",
        onRemove: () => updateFilters({ ...filters, onSaleOnly: false }),
      });
    }
    if (filters.beginnerFriendlyOnly) {
      chips.push({
        key: "beginner",
        label: "Beginner Friendly",
        onRemove: () => updateFilters({ ...filters, beginnerFriendlyOnly: false }),
      });
    }
    if (filters.noSolderingOnly) {
      chips.push({
        key: "noSolder",
        label: "No Soldering",
        onRemove: () => updateFilters({ ...filters, noSolderingOnly: false }),
      });
    }
    if (filters.verifiedOnly) {
      chips.push({
        key: "verified",
        label: "Verified Specs Only",
        onRemove: () => updateFilters({ ...filters, verifiedOnly: false }),
      });
    }
    return chips;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters]);

  const productById = useMemo(
    () => new Map(products.map((p) => [p.id, p])),
    [products]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <ComingSoonBanner showNotifyForm source="shop-catalogue" />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold">{title}</h1>
          {description && <p className="mt-1 text-sm text-muted">{description}</p>}
        </div>
        <Button
          type="button"
          variant="outline"
          className="lg:hidden"
          onClick={() => setMobileSheetOpen(true)}
        >
          <SlidersHorizontal className="h-4 w-4" />
          Filters {activeChips.length > 0 ? `(${activeChips.length})` : ""}
        </Button>
      </div>

      {/* Complete Kits First */}
      {matchingKits.length > 0 && (
        <div className="mb-10">
          <KitsSection
            heading={`Complete ${title} kits`}
            kits={matchingKits}
          />
          <div className="mt-8 border-t border-border pt-6">
            <h2 className="font-heading text-xl font-bold">Components and parts</h2>
          </div>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[270px_1fr]">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block rounded-2xl border border-border bg-surface p-5 h-fit sticky top-20">
          <AmazonFilterSidebar
            categories={categories}
            activeCategorySlug={activeCategorySlug}
            filters={filters}
            facets={facets}
            onChange={updateFilters}
          />
        </aside>

        {/* Results Column */}
        <div className="space-y-5">
          {/* AI Natural-Language Filter & Save Search Bar */}
          <form
            onSubmit={handleApplyNlFilter}
            className="flex flex-wrap items-center gap-2 rounded-2xl border border-ai/30 bg-ai/5 p-2.5"
          >
            <Sparkles className="ml-1.5 h-4 w-4 text-ai shrink-0" />
            <input
              type="text"
              value={nlPrompt}
              onChange={(e) => setNlPrompt(e.target.value)}
              placeholder="AI Filter: e.g. 'sensor under ₹300 compatible with ESP32' or 'small beginner parts'"
              aria-label="Natural language AI filter"
              className="h-8 flex-1 min-w-[200px] bg-transparent px-1 text-xs text-text placeholder:text-muted focus:outline-none"
            />
            <Button type="submit" size="sm" variant="ai" disabled={applyingNl}>
              {applyingNl ? "Applying..." : "Apply AI Filter"}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSavePreset}
              disabled={savingFilter}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Save Search
            </Button>
          </form>

          {/* Top Sort & Count Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
            <span className="text-muted">
              Showing <strong className="text-text">{filteredProducts.length}</strong>{" "}
              {filteredProducts.length === 1 ? "component" : "components"}
            </span>
            <div className="flex items-center gap-2">
              <label htmlFor="catalogue-sort" className="text-xs text-muted">
                Sort by:
              </label>
              <select
                id="catalogue-sort"
                value={filters.sort}
                onChange={(e) =>
                  updateFilters({ ...filters, sort: e.target.value as FilterSort })
                }
                className="h-8 rounded-lg border border-border bg-bg px-2.5 text-xs text-text focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="relevance">Relevance</option>
                {isLive && <option value="price_asc">Price: Low to High</option>}
                {isLive && <option value="price_desc">Price: High to Low</option>}
                <option value="popularity">Popularity</option>
                <option value="newest">Newest</option>
                <option value="rating">Customer Rating</option>
              </select>
            </div>
          </div>

          {/* Active Filter Chips */}
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {activeChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-primary/10 px-3 py-1 text-xs font-medium text-primary hover:bg-primary/20 transition-colors"
                >
                  <span>{chip.label}</span>
                  <X className="h-3 w-3" />
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  updateFilters({
                    ...DEFAULT_FILTERS,
                    categorySlug: activeCategorySlug,
                  })
                }
                className="text-xs font-medium text-muted hover:text-text underline ml-1"
              >
                Clear all
              </button>
            </div>
          )}

          {/* Product Grid */}
          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3">
              <p className="font-heading text-lg font-semibold">No components match those filters</p>
              <p className="text-sm text-muted">
                Try clearing a few filters or including out-of-stock items.
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  updateFilters({
                    ...DEFAULT_FILTERS,
                    categorySlug: activeCategorySlug,
                    inStockOnly: false,
                  })
                }
              >
                Reset Filters
              </Button>
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {filteredProducts.map((item) => {
                const full = productById.get(item.entityId);
                if (full) {
                  return <ProductCard key={item.id} product={full} />;
                }
                const cardDisplayPrice = getDisplayPrice(
                  {
                    price_paise: item.pricePaise,
                    mrp_paise: item.mrpPaise,
                    priceVerified: item.priceVerified === true,
                  },
                  shopMode
                );
                const discount = cardDisplayPrice
                  ? calculateDiscountPercent(cardDisplayPrice.mrpPaise, cardDisplayPrice.pricePaise)
                  : 0;
                return (
                  <div
                    key={item.id}
                    className="group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 transition-all hover:border-primary/50 hover:shadow-md"
                  >
                    <Link href={`/products/${item.slug}`} className="block space-y-3">
                      <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
                        {item.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <Cpu className="h-12 w-12 text-muted/60" />
                        )}
                        {discount > 0 && (
                          <Badge variant="accent" className="absolute left-2.5 top-2.5">
                            {discount}% OFF
                          </Badge>
                        )}
                      </div>
                      <div>
                        <div className="flex items-center justify-between text-xs text-muted">
                          <span>{item.brand}</span>
                          <span className="font-mono text-[11px]">{item.sku}</span>
                        </div>
                        <h3 className="mt-1 font-heading text-base font-semibold text-text line-clamp-2 group-hover:text-primary">
                          {item.name}
                        </h3>
                        <p className="mt-1 text-xs text-muted line-clamp-2">
                          {item.shortDescription}
                        </p>
                      </div>
                    </Link>

                    <div className="mt-4 flex items-center justify-between border-t border-border/60 pt-3">
                      {(() => {
                        const displayPrice = cardDisplayPrice;
                        if (isLive && displayPrice) {
                          return (
                            <>
                              <div>
                                <span className="font-heading text-lg font-bold text-text">
                                  {displayPrice.formatted}
                                </span>
                                <div className="text-[11px]">
                                  {item.inStock ? (
                                    <span className="text-success">In Stock</span>
                                  ) : (
                                    <span className="text-danger">Out of Stock</span>
                                  )}
                                </div>
                              </div>
                              <Button
                                size="sm"
                                disabled={!item.inStock}
                                onClick={() => {
                                  addItem({
                                    productId: item.entityId,
                                    slug: item.slug,
                                    name: item.name,
                                    sku: item.sku,
                                    pricePaise: item.pricePaise,
                                    mrpPaise: item.mrpPaise,
                                    gstRate: Number(item.gstRate ?? 18),
                                    imageUrl: item.imageUrl,
                                    stockQty: item.stockQty,
                                  });
                                  toast("Added to cart", { description: item.name, type: "success" });
                                  setDrawerOpen(true);
                                }}
                              >
                                <ShoppingCart className="h-3.5 w-3.5" />
                                Add
                              </Button>
                            </>
                          );
                        }
                        return (
                          <div className="flex w-full items-center justify-between gap-2">
                            <Badge variant="warning">Coming soon</Badge>
                            <AddToPartsListButton
                              compact
                              label="Add to list"
                              item={{
                                productId: item.entityId,
                                slug: item.slug,
                                name: item.name,
                                sku: item.sku,
                                category: item.categoryName || null,
                                imageUrl: item.imageUrl,
                                specSummary: item.shortDescription || null,
                              }}
                            />
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Bottom Sheet */}
      {mobileSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Filter components"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileSheetOpen(false)}
          />
          <div className="relative z-10 flex max-h-[85vh] flex-col rounded-t-3xl border-t border-border bg-surface shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-5 py-4">
              <span className="font-heading text-base font-semibold">Filters</span>
              <button
                type="button"
                onClick={() => setMobileSheetOpen(false)}
                aria-label="Close filters"
                className="rounded-lg p-1 text-muted hover:text-text"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <AmazonFilterSidebar
                categories={categories}
                activeCategorySlug={activeCategorySlug}
                filters={filters}
                facets={facets}
                onChange={updateFilters}
              />
            </div>
            <div className="border-t border-border bg-bg p-4 flex items-center gap-3">
              <Button
                variant="outline"
                className="flex-1"
                onClick={() =>
                  updateFilters({
                    ...DEFAULT_FILTERS,
                    categorySlug: activeCategorySlug,
                  })
                }
              >
                Clear All
              </Button>
              <Button className="flex-1" onClick={() => setMobileSheetOpen(false)}>
                Show {filteredProducts.length} results
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
