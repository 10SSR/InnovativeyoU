"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  Layers,
  ArrowRight,
  ShoppingCart,
  Bell,
  CheckCircle2,
  Sparkles,
  Award,
  SlidersHorizontal,
} from "lucide-react";
import type { KitBadgeKey } from "@/types/domain";
import type { SearchIndexItem } from "@/lib/search/engine";
import { computeProjectTypeBadges } from "@/lib/kits/badges";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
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

const LEVEL_ORDER: Record<string, number> = {
  beginner: 1,
  intermediate: 2,
  advanced: 3,
};

type KitSortOption =
  | "relevance"
  | "price_asc"
  | "price_desc"
  | "size"
  | "weight"
  | "difficulty"
  | "newest";

export function KitsSection({
  heading,
  subtitle,
  kits,
  matchedSuperlativeBadge,
  pageSize = 12,
}: {
  heading: string;
  subtitle?: string;
  kits: SearchIndexItem[];
  matchedSuperlativeBadge?: KitBadgeKey | null;
  pageSize?: number;
}) {
  const isShopLive = useIsShopLive();
  const addKit = useCartStore((s) => s.addKit);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const [sizeFilter, setSizeFilter] = useState<string>("all");
  const [tierFilter, setTierFilter] = useState<string>("all");
  const [levelFilter, setLevelFilter] = useState<string>("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<string>("all");
  const [solderingFilter, setSolderingFilter] = useState<string>("all");
  const [platformFilter, setPlatformFilter] = useState<string>("all");
  const [suitabilityFilter, setSuitabilityFilter] = useState<string>("all");
  const [branchFilter, setBranchFilter] = useState<string>("all");
  const [scaleFilter, setScaleFilter] = useState<string>("all");
  const [driveFilter, setDriveFilter] = useState<string>("all");
  const [terrainFilter, setTerrainFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<KitSortOption>("relevance");
  const [visibleCount, setVisibleCount] = useState<number>(pageSize);
  const [showMoreFilters, setShowMoreFilters] = useState<boolean>(false);
  const [notifiedIds, setNotifiedIds] = useState<Set<string>>(new Set());

  // Compute Top Picks badges within the matching kits (grouped by dominant projectType or overall set)
  const { topPicks, kitById } = useMemo(() => {
    const map = new Map(kits.map((k) => [k.id, k]));
    const { topPicks: computed } = computeProjectTypeBadges(kits);
    if (matchedSuperlativeBadge) {
      computed.sort((a, b) => {
        if (a.badge.key === matchedSuperlativeBadge) return -1;
        if (b.badge.key === matchedSuperlativeBadge) return 1;
        return 0;
      });
    }
    return { topPicks: computed, kitById: map };
  }, [kits, matchedSuperlativeBadge]);

  // Available facet values
  const facets = useMemo(() => {
    const sizes = new Set<string>();
    const tiers = new Set<string>();
    const levels = new Set<string>();
    const platforms = new Set<string>();
    const suitabilities = new Set<string>();
    const branches = new Set<string>();
    const scales = new Set<string>();
    const drives = new Set<string>();
    const terrains = new Set<string>();

    for (const k of kits) {
      if (k.sizeClass && k.sizeClass !== "any") sizes.add(k.sizeClass);
      if (k.performanceTier) tiers.add(k.performanceTier);
      if (k.level) levels.add(k.level);
      if (k.platform) platforms.add(k.platform);
      for (const s of k.suitabilityTags ?? []) suitabilities.add(s);
      for (const b of k.branchTags ?? []) branches.add(b);
      if (k.scaleClass) scales.add(k.scaleClass);
      if (k.driveType) drives.add(k.driveType);
      if (k.terrain) terrains.add(k.terrain);
    }

    return {
      sizes: Array.from(sizes),
      tiers: Array.from(tiers),
      levels: Array.from(levels),
      platforms: Array.from(platforms),
      suitabilities: Array.from(suitabilities),
      branches: Array.from(branches),
      scales: Array.from(scales),
      drives: Array.from(drives),
      terrains: Array.from(terrains),
    };
  }, [kits]);

  const filteredAndSorted = useMemo(() => {
    const list = kits.filter((k) => {
      if (sizeFilter !== "all" && k.sizeClass !== sizeFilter) return false;
      if (tierFilter !== "all" && k.performanceTier !== tierFilter) return false;
      if (levelFilter !== "all" && k.level !== levelFilter) return false;
      if (availabilityFilter !== "all") {
        if (!isShopLive) {
          if (availabilityFilter !== "coming_soon") return false;
        } else if ((k.availability ?? "coming_soon") !== availabilityFilter) {
          return false;
        }
      }
      if (solderingFilter === "no" && k.solderingRequired) return false;
      if (solderingFilter === "yes" && !k.solderingRequired) return false;
      if (platformFilter !== "all" && k.platform !== platformFilter) return false;
      if (suitabilityFilter !== "all" && !(k.suitabilityTags ?? []).includes(suitabilityFilter)) {
        return false;
      }
      if (branchFilter !== "all" && !(k.branchTags ?? []).includes(branchFilter)) return false;
      if (scaleFilter !== "all" && k.scaleClass !== scaleFilter) return false;
      if (driveFilter !== "all" && k.driveType !== driveFilter) return false;
      if (terrainFilter !== "all" && k.terrain !== terrainFilter) return false;
      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case "price_asc":
        sorted.sort((a, b) => {
          const ap = a.pricePaise > 0 ? a.pricePaise : Infinity;
          const bp = b.pricePaise > 0 ? b.pricePaise : Infinity;
          return ap - bp;
        });
        break;
      case "price_desc":
        sorted.sort((a, b) => b.pricePaise - a.pricePaise);
        break;
      case "size":
        sorted.sort(
          (a, b) =>
            (SIZE_ORDER[a.sizeClass ?? "any"] ?? 5) - (SIZE_ORDER[b.sizeClass ?? "any"] ?? 5)
        );
        break;
      case "weight":
        sorted.sort((a, b) => {
          const aw = a.weightVerified && a.weightG ? a.weightG : Infinity;
          const bw = b.weightVerified && b.weightG ? b.weightG : Infinity;
          return aw - bw;
        });
        break;
      case "difficulty":
        sorted.sort(
          (a, b) =>
            (LEVEL_ORDER[a.level ?? "intermediate"] ?? 2) -
            (LEVEL_ORDER[b.level ?? "intermediate"] ?? 2)
        );
        break;
      case "newest":
        sorted.sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
        break;
      case "relevance":
      default:
        break;
    }
    return sorted;
  }, [
    kits,
    isShopLive,
    sizeFilter,
    tierFilter,
    levelFilter,
    availabilityFilter,
    solderingFilter,
    platformFilter,
    suitabilityFilter,
    branchFilter,
    scaleFilter,
    driveFilter,
    terrainFilter,
    sortBy,
  ]);

  const handleAddCompleteKit = (kit: SearchIndexItem) => {
    if (!kit.itemsSummary || kit.itemsSummary.length === 0) {
      toast("Open kit page to add parts", { type: "info" });
      return;
    }
    addKit({
      kitId: kit.entityId,
      kitName: kit.name,
      kitImageUrl: kit.imageUrl,
      discountPercent: kit.discountPercent ?? 0,
      requiredProductIds: kit.itemsSummary.filter((i) => i.isRequired).map((i) => i.productId),
      items: kit.itemsSummary.map((i) => ({
        productId: i.productId,
        slug: i.slug,
        name: i.name,
        sku: i.sku,
        pricePaise: i.pricePaise,
        mrpPaise: i.mrpPaise,
        gstRate: i.gstRate,
        imageUrl: i.imageUrl,
        stockQty: i.stockQty,
        quantity: i.quantity,
        kitIsRequired: i.isRequired,
      })),
    });
    toast("Complete kit added to cart", { description: kit.name, type: "success" });
    setDrawerOpen(true);
  };

  const handleNotifyMe = async (kit: SearchIndexItem) => {
    setNotifiedIds((prev) => new Set(prev).add(kit.id));
    try {
      await fetch("/api/alerts/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kitId: kit.entityId, kitSlug: kit.slug, kitName: kit.name }),
      });
    } catch {
      // non-blocking
    }
    toast("We'll notify you when parts are in stock", {
      description: kit.name,
      type: "success",
    });
  };

  if (kits.length === 0) return null;

  const visibleTopPicks = isShopLive
    ? topPicks
    : topPicks.filter((tp) => tp.badge.key !== "best_value");

  const visibleKits = filteredAndSorted.slice(0, visibleCount);
  const remaining = filteredAndSorted.length - visibleKits.length;

  return (
    <section aria-labelledby="search-kits-heading" className="space-y-5">
      {/* Section Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="search-kits-heading" className="font-heading text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            {heading} ({filteredAndSorted.length})
          </h2>
          <p className="text-xs text-muted mt-0.5">
            {subtitle ?? "All matching complete kits first — every size, tier, and difficulty level."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => setShowMoreFilters((v) => !v)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {showMoreFilters ? "Hide kit filters" : "Kit filters"}
          </Button>

          <select
            aria-label="Sort kits"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as KitSortOption)}
            className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
          >
            <option value="relevance">Sort: Relevance</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="size">Size (Micro to Large)</option>
            <option value="weight">Lightest (Verified weight)</option>
            <option value="difficulty">Difficulty (Beginner first)</option>
            <option value="newest">Newest</option>
          </select>
        </div>
      </div>

      {/* Top Picks Badge Row */}
      {filteredAndSorted.length > 0 && visibleTopPicks.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
            <Award className="h-4 w-4" />
            Top picks (verified specs)
          </div>
          <div className="flex gap-3 overflow-x-auto pb-2">
            {visibleTopPicks.map(({ badge, kitId }) => {
              const kit = kitById.get(kitId);
              if (!kit) return null;
              const isHighlighted = matchedSuperlativeBadge === badge.key;
              return (
                <Link
                  key={badge.key}
                  href={`/kits/${kit.slug}`}
                  className={`min-w-[210px] max-w-[240px] shrink-0 rounded-xl border p-3 transition-all hover:border-primary/60 ${
                    isHighlighted
                      ? "border-primary bg-primary/10 ring-1 ring-primary/40"
                      : "border-border bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <Badge variant={isHighlighted ? "primary" : "accent"} className="text-[10px]">
                      {badge.label}
                    </Badge>
                    {badge.verified && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-success">
                        <CheckCircle2 className="h-3 w-3" />
                        verified
                      </span>
                    )}
                  </div>
                  <p className="mt-2 font-heading text-xs font-semibold text-text line-clamp-2">
                    {kit.name}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted">
                    <span>{badge.valueLabel ?? kit.performanceTier}</span>
                    <span className="font-mono font-semibold text-text">
                      {isShopLive && kit.pricePaise > 0 && kit.availability !== "coming_soon"
                        ? formatINR(kit.pricePaise)
                        : "Coming soon"}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Kit Filters Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-surface/60 p-3">
        {facets.sizes.length > 0 && (
          <select
            aria-label="Filter kits by size"
            value={sizeFilter}
            onChange={(e) => setSizeFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
          >
            <option value="all">All Sizes</option>
            {facets.sizes.map((s) => (
              <option key={s} value={s} className="capitalize">
                {s}
              </option>
            ))}
          </select>
        )}

        {facets.tiers.length > 0 && (
          <select
            aria-label="Filter kits by tier"
            value={tierFilter}
            onChange={(e) => setTierFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
          >
            <option value="all">All Tiers</option>
            {facets.tiers.map((t) => (
              <option key={t} value={t} className="capitalize">
                {t}
              </option>
            ))}
          </select>
        )}

        {facets.levels.length > 0 && (
          <select
            aria-label="Filter kits by difficulty"
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
          >
            <option value="all">All Levels</option>
            {facets.levels.map((l) => (
              <option key={l} value={l} className="capitalize">
                {l}
              </option>
            ))}
          </select>
        )}

        {isShopLive && (
          <select
            aria-label="Filter kits by availability"
            value={availabilityFilter}
            onChange={(e) => setAvailabilityFilter(e.target.value)}
            className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
          >
            <option value="all">All Availability</option>
            <option value="in_stock">In Stock (Buyable)</option>
            <option value="partial">Partial Stock</option>
            <option value="coming_soon">Coming Soon</option>
          </select>
        )}

        <select
          aria-label="Filter kits by soldering"
          value={solderingFilter}
          onChange={(e) => setSolderingFilter(e.target.value)}
          className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
        >
          <option value="all">Soldering: Any</option>
          <option value="no">No Soldering</option>
          <option value="yes">Soldering Required</option>
        </select>

        {showMoreFilters && (
          <>
            {facets.platforms.length > 0 && (
              <select
                aria-label="Filter kits by platform"
                value={platformFilter}
                onChange={(e) => setPlatformFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
              >
                <option value="all">All Platforms</option>
                {facets.platforms.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            )}

            {facets.suitabilities.length > 0 && (
              <select
                aria-label="Filter kits by project level"
                value={suitabilityFilter}
                onChange={(e) => setSuitabilityFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
              >
                <option value="all">All Project Levels</option>
                {facets.suitabilities.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            {facets.branches.length > 0 && (
              <select
                aria-label="Filter kits by branch"
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
              >
                <option value="all">All Branches</option>
                {facets.branches.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            )}

            {facets.scales.length > 0 && (
              <select
                aria-label="Filter RC kits by scale"
                value={scaleFilter}
                onChange={(e) => setScaleFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
              >
                <option value="all">All Scales</option>
                {facets.scales.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            {facets.drives.length > 0 && (
              <select
                aria-label="Filter RC kits by drive type"
                value={driveFilter}
                onChange={(e) => setDriveFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
              >
                <option value="all">All Drives</option>
                {facets.drives.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            )}

            {facets.terrains.length > 0 && (
              <select
                aria-label="Filter RC kits by terrain"
                value={terrainFilter}
                onChange={(e) => setTerrainFilter(e.target.value)}
                className="h-8 rounded-lg border border-border bg-surface px-2.5 text-xs text-text"
              >
                <option value="all">All Terrains</option>
                {facets.terrains.map((t) => (
                  <option key={t} value={t} className="capitalize">
                    {t}
                  </option>
                ))}
              </select>
            )}
          </>
        )}
      </div>

      {/* Full Grid of Matching Kits */}
      {visibleKits.length === 0 ? (
        <div className="rounded-xl border border-border bg-surface p-6 text-center text-sm text-muted">
          No kits match the selected kit filters. Try clearing a filter above.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleKits.map((kit) => {
            const avail = kit.availability ?? (kit.inStock ? "in_stock" : "coming_soon");
            const isBuyable = avail === "in_stock" && kit.pricePaise > 0;
            const isNotified = notifiedIds.has(kit.id);

            return (
              <div
                key={kit.id}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 transition-all hover:border-primary/60 hover:shadow-md"
              >
                <div className="space-y-3">
                  <Link href={`/kits/${kit.slug}`} className="block space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {kit.performanceTier && (
                        <Badge variant="accent" className="capitalize">
                          {kit.performanceTier}
                        </Badge>
                      )}
                      {kit.sizeClass && kit.sizeClass !== "any" && (
                        <Badge variant="muted" className="capitalize">
                          {kit.sizeClass}
                        </Badge>
                      )}
                      {kit.level && (
                        <Badge variant="primary" className="capitalize">
                          {kit.level}
                        </Badge>
                      )}
                      {isShopLive && avail === "in_stock" ? (
                        <Badge variant="success">In stock</Badge>
                      ) : isShopLive && avail === "partial" ? (
                        <Badge variant="warning">Partial stock</Badge>
                      ) : (
                        <Badge variant="warning">Coming soon</Badge>
                      )}
                      {kit.badges?.slice(0, 2).map((b) => (
                        <Badge key={b.key} variant="primary" className="text-[10px]">
                          {b.label}
                        </Badge>
                      ))}
                    </div>

                    <div>
                      <h3 className="font-heading text-base font-semibold text-text group-hover:text-primary transition-colors">
                        {kit.name}
                      </h3>
                      <p className="mt-1 text-xs text-muted line-clamp-2">
                        {kit.shortDescription}
                      </p>
                    </div>
                  </Link>

                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                    <span>{kit.itemCount ?? 0} parts</span>
                    {kit.difficulty && <span>&bull; Diff {kit.difficulty}</span>}
                    {kit.solderingRequired === false && <span>&bull; No soldering</span>}
                    {kit.weightVerified && kit.weightG ? (
                      <span className="inline-flex items-center gap-0.5 text-success">
                        &bull; <CheckCircle2 className="h-3 w-3" /> {Math.round(kit.weightG)}g verified
                      </span>
                    ) : kit.designGoals && kit.designGoals.length > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-ai">
                        &bull; <Sparkles className="h-3 w-3" /> {kit.designGoals[0]}
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <div>
                    {isShopLive && isBuyable ? (
                      <>
                        <span className="font-heading text-lg font-bold text-text">
                          {formatINR(kit.pricePaise)}
                        </span>
                        {kit.mrpPaise > kit.pricePaise && (
                          <span className="ml-1.5 text-xs text-muted line-through">
                            {formatINR(kit.mrpPaise)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-sm font-semibold text-warning">Coming soon</span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isShopLive && isBuyable ? (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleAddCompleteKit(kit)}
                      >
                        <ShoppingCart className="h-3.5 w-3.5" />
                        Add complete kit
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={isNotified}
                        onClick={() => void handleNotifyMe(kit)}
                      >
                        <Bell className="h-3.5 w-3.5" />
                        {isNotified ? "Notified" : "Notify me"}
                      </Button>
                    )}
                    <Link
                      href={`/kits/${kit.slug}`}
                      aria-label={`View ${kit.name}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border text-muted hover:border-primary hover:text-primary"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {remaining > 0 && (
        <div className="flex justify-center pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setVisibleCount((c) => c + pageSize)}
          >
            Load more kits ({remaining} remaining)
          </Button>
        </div>
      )}
    </section>
  );
}
