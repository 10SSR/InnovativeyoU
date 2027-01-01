"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronUp, ShieldCheck, Cpu } from "lucide-react";
import type { Category } from "@/types/domain";
import {
  COMPAT_BOARDS,
  PRICE_PRESETS,
  type ComputedFacets,
  type FilterState,
} from "@/lib/search/filters";
import { cn } from "@/lib/utils/cn";
import { getCachedSearchState } from "@/lib/search/client-cache";
import { matchesTypoTolerantText } from "@/lib/search/typo";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";

function FilterSection({
  title,
  defaultOpen = true,
  children,
}: {
  title: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-border pt-3.5 first:border-t-0 first:pt-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between text-left font-heading text-xs font-semibold uppercase tracking-wider text-text"
        aria-expanded={open}
      >
        <span>{title}</span>
        {open ? (
          <ChevronUp className="h-3.5 w-3.5 text-muted" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-muted" />
        )}
      </button>
      {open && <div className="mt-2.5 space-y-2">{children}</div>}
    </div>
  );
}

function toggleArrayValue(arr: string[], val: string): string[] {
  return arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];
}

export function AmazonFilterSidebar({
  categories,
  activeCategorySlug,
  filters,
  facets,
  onChange,
}: {
  categories: Category[];
  activeCategorySlug?: string;
  filters: FilterState;
  facets: ComputedFacets;
  onChange: (next: FilterState) => void;
}) {
  const isShopLive = useIsShopLive();
  const [minPriceInr, setMinPriceInr] = useState(
    filters.minPricePaise !== undefined ? String(Math.round(filters.minPricePaise / 100)) : ""
  );
  const [maxPriceInr, setMaxPriceInr] = useState(
    filters.maxPricePaise !== undefined ? String(Math.round(filters.maxPricePaise / 100)) : ""
  );
  const [compatSearch, setCompatSearch] = useState("");
  const [brandSearch, setBrandSearch] = useState("");
  const vocab = getCachedSearchState()?.vocabulary;

  const applyPriceInputs = (minStr: string, maxStr: string) => {
    const minN = minStr.trim() ? Number(minStr) : undefined;
    const maxN = maxStr.trim() ? Number(maxStr) : undefined;
    onChange({
      ...filters,
      minPricePaise: minN !== undefined && !Number.isNaN(minN) ? Math.max(0, minN * 100) : undefined,
      maxPricePaise: maxN !== undefined && !Number.isNaN(maxN) ? Math.max(0, maxN * 100) : undefined,
    });
  };

  const isMotorCategory = activeCategorySlug === "motors" || activeCategorySlug === "drone-parts";
  const isBatteryCategory = activeCategorySlug === "batteries-power";

  return (
    <div className="space-y-4 text-sm">
      {/* Categories */}
      <FilterSection title="Categories" defaultOpen={true}>
        <ul className="space-y-1 text-xs">
          <li>
            <Link
              href="/categories"
              className={cn(
                "block rounded-lg px-2.5 py-1.5 transition-colors",
                !activeCategorySlug
                  ? "bg-primary/15 text-primary font-semibold"
                  : "text-muted hover:bg-surface-2 hover:text-text"
              )}
            >
              All Components
            </Link>
          </li>
          {categories.map((cat) => (
            <li key={cat.id}>
              <Link
                href={`/categories/${cat.slug}`}
                className={cn(
                  "block rounded-lg px-2.5 py-1.5 transition-colors",
                  activeCategorySlug === cat.slug
                    ? "bg-primary/15 text-primary font-semibold"
                    : "text-muted hover:bg-surface-2 hover:text-text"
                )}
              >
                {cat.name}
              </Link>
            </li>
          ))}
        </ul>
      </FilterSection>

      {/* Availability & Deals (live shop only) */}
      {isShopLive && (
      <FilterSection title="Availability & Deals" defaultOpen={true}>
        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.inStockOnly}
              onChange={(e) => onChange({ ...filters, inStockOnly: e.target.checked })}
              className="rounded border-border accent-primary"
            />
            <span>In Stock Only</span>
          </span>
          <span className="font-mono text-[11px] text-muted">{facets.inStockCount}</span>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.onSaleOnly}
              onChange={(e) => onChange({ ...filters, onSaleOnly: e.target.checked })}
              className="rounded border-border accent-primary"
            />
            <span>On Sale / Discounted</span>
          </span>
          <span className="font-mono text-[11px] text-muted">{facets.onSaleCount}</span>
        </label>

        <label className="flex items-center gap-2 text-xs cursor-pointer">
          <input
            type="checkbox"
            checked={filters.freeShippingOnly}
            onChange={(e) => onChange({ ...filters, freeShippingOnly: e.target.checked })}
            className="rounded border-border accent-primary"
          />
          <span>Free Shipping Eligible (₹999+)</span>
        </label>
      </FilterSection>
      )}

      {/* Price Range (live shop only) */}
      {isShopLive && (
      <FilterSection title="Price (INR)" defaultOpen={true}>
        <div className="space-y-1">
          {PRICE_PRESETS.map((preset) => {
            const active =
              filters.minPricePaise === preset.minPaise &&
              filters.maxPricePaise === preset.maxPaise;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  if (active) {
                    setMinPriceInr("");
                    setMaxPriceInr("");
                    onChange({ ...filters, minPricePaise: undefined, maxPricePaise: undefined });
                  } else {
                    setMinPriceInr(preset.minPaise ? String(preset.minPaise / 100) : "");
                    setMaxPriceInr(preset.maxPaise ? String(preset.maxPaise / 100) : "");
                    onChange({
                      ...filters,
                      minPricePaise: preset.minPaise,
                      maxPricePaise: preset.maxPaise,
                    });
                  }
                }}
                className={cn(
                  "block w-full rounded-lg px-2 py-1 text-left text-xs transition-colors",
                  active ? "bg-primary/15 text-primary font-semibold" : "text-muted hover:text-text"
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 pt-1">
          <input
            type="number"
            min={0}
            placeholder="Min ₹"
            value={minPriceInr}
            onChange={(e) => setMinPriceInr(e.target.value)}
            aria-label="Minimum price in INR"
            className="h-8 w-full rounded-lg border border-border bg-bg px-2 text-xs text-text"
          />
          <span className="text-muted text-xs">–</span>
          <input
            type="number"
            min={0}
            placeholder="Max ₹"
            value={maxPriceInr}
            onChange={(e) => setMaxPriceInr(e.target.value)}
            aria-label="Maximum price in INR"
            className="h-8 w-full rounded-lg border border-border bg-bg px-2 text-xs text-text"
          />
          <button
            type="button"
            onClick={() => applyPriceInputs(minPriceInr, maxPriceInr)}
            className="h-8 rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-medium hover:border-primary"
          >
            Go
          </button>
        </div>
      </FilterSection>
      )}

      {/* Compatible With */}
      <FilterSection title="Compatible With" defaultOpen={true}>
        <input
          type="search"
          value={compatSearch}
          onChange={(e) => setCompatSearch(e.target.value)}
          placeholder="Filter boards (e.g. arduino — typo-friendly)..."
          aria-label="Filter compatible boards"
          className="mb-2 h-7 w-full rounded-md border border-border bg-surface-2 px-2 text-xs text-text placeholder:text-muted focus:border-primary focus:outline-none"
        />
        <div className="space-y-1">
          {(() => {
            const matchedBoards = COMPAT_BOARDS.filter((board) =>
              matchesTypoTolerantText(`${board.label} ${board.id}`, compatSearch, vocab)
            );
            if (matchedBoards.length === 0) {
              return (
                <p className="px-2 py-1.5 text-xs text-muted">
                  No matching boards
                </p>
              );
            }
            return matchedBoards.map((board) => {
            const facet = facets.compatBoards.find((f) => f.value === board.id);
            const count = facet?.count ?? 0;
            const active = filters.compatibleWith === board.id;
            return (
              <button
                key={board.id}
                type="button"
                disabled={count === 0 && !active}
                onClick={() =>
                  onChange({
                    ...filters,
                    compatibleWith: active ? undefined : board.id,
                  })
                }
                className={cn(
                  "flex w-full items-center justify-between rounded-lg px-2 py-1 text-xs transition-colors",
                  active
                    ? "bg-primary/15 text-primary font-semibold"
                    : count === 0
                      ? "text-muted/40 cursor-not-allowed"
                      : "text-muted hover:bg-surface-2 hover:text-text"
                )}
              >
                <span className="flex items-center gap-1.5">
                  <Cpu className="h-3 w-3" />
                  {board.label}
                </span>
                <span className="font-mono text-[11px]">{count}</span>
              </button>
            );
          });
          })()}
        </div>
      </FilterSection>

      {/* Brand */}
      {facets.brands.length > 0 && (
        <FilterSection title="Brand" defaultOpen={false}>
          <input
            type="search"
            value={brandSearch}
            onChange={(e) => setBrandSearch(e.target.value)}
            placeholder="Filter brands..."
            aria-label="Filter brands"
            className="mb-2 h-7 w-full rounded-md border border-border bg-surface-2 px-2 text-xs text-text placeholder:text-muted focus:border-primary focus:outline-none"
          />
          <div className="max-h-44 overflow-y-auto space-y-1 pr-1">
            {facets.brands
              .filter((b) => matchesTypoTolerantText(b.label, brandSearch, vocab))
              .map((b) => {
              const checked = filters.brands.includes(b.value);
              const disabled = b.count === 0 && !checked;
              return (
                <label
                  key={b.value}
                  className={cn(
                    "flex items-center justify-between gap-2 text-xs",
                    disabled ? "text-muted/40 cursor-not-allowed" : "cursor-pointer"
                  )}
                >
                  <span className="flex items-center gap-2 truncate">
                    <input
                      type="checkbox"
                      disabled={disabled}
                      checked={checked}
                      onChange={() =>
                        onChange({
                          ...filters,
                          brands: toggleArrayValue(filters.brands, b.value),
                        })
                      }
                      className="rounded border-border accent-primary"
                    />
                    <span className="truncate">{b.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-muted">{b.count}</span>
                </label>
              );
            })}
          </div>
        </FilterSection>
      )}

      {/* Customer Rating */}
      <FilterSection title="Rating" defaultOpen={false}>
        {[4, 3].map((r) => {
          const active = filters.minRating === r;
          return (
            <button
              key={r}
              type="button"
              onClick={() =>
                onChange({ ...filters, minRating: active ? undefined : r })
              }
              className={cn(
                "block w-full rounded-lg px-2 py-1 text-left text-xs",
                active ? "bg-primary/15 text-primary font-semibold" : "text-muted hover:text-text"
              )}
            >
              {r}★ &amp; Up
            </button>
          );
        })}
      </FilterSection>

      {/* Build Size Class & Weight */}
      <FilterSection title="Build Size & Weight" defaultOpen={false}>
        {facets.sizeClasses.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {facets.sizeClasses.map((sc) => {
              const active = filters.sizeClasses.includes(sc.value);
              const disabled = sc.count === 0 && !active;
              return (
                <button
                  key={sc.value}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...filters,
                      sizeClasses: toggleArrayValue(filters.sizeClasses, sc.value),
                    })
                  }
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] capitalize transition-colors",
                    active
                      ? "border-primary bg-primary/15 text-primary font-semibold"
                      : disabled
                        ? "border-border/50 text-muted/40 cursor-not-allowed"
                        : "border-border text-muted hover:border-primary/60 hover:text-text"
                  )}
                >
                  {sc.label} ({sc.count})
                </button>
              );
            })}
          </div>
        )}
        <div className="flex items-center gap-1.5 pt-1">
          <input
            type="number"
            min={0}
            placeholder="Min g"
            value={filters.minWeightG ?? ""}
            onChange={(e) =>
              onChange({
                ...filters,
                minWeightG: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            aria-label="Minimum weight in grams"
            className="h-8 w-full rounded-lg border border-border bg-bg px-2 text-xs text-text"
          />
          <span className="text-muted text-xs">–</span>
          <input
            type="number"
            min={0}
            placeholder="Max g"
            value={filters.maxWeightG ?? ""}
            onChange={(e) =>
              onChange({
                ...filters,
                maxWeightG: e.target.value ? Number(e.target.value) : undefined,
              })
            }
            aria-label="Maximum weight in grams"
            className="h-8 w-full rounded-lg border border-border bg-bg px-2 text-xs text-text"
          />
        </div>
      </FilterSection>

      {/* Electrical Filters */}
      <FilterSection title="Voltage & Interface" defaultOpen={false}>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            {facets.voltages.map((v) => {
              const active = filters.voltages.includes(v.value);
              const disabled = v.count === 0 && !active;
              return (
                <button
                  key={v.value}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...filters,
                      voltages: toggleArrayValue(filters.voltages, v.value),
                    })
                  }
                  className={cn(
                    "rounded-lg border px-2 py-1 text-xs",
                    active
                      ? "border-primary bg-primary/15 text-primary font-semibold"
                      : disabled
                        ? "border-border/50 text-muted/40 cursor-not-allowed"
                        : "border-border text-muted hover:text-text"
                  )}
                >
                  {v.label} ({v.count})
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {facets.interfaces.map((ifc) => {
              const active = filters.interfaces.includes(ifc.value);
              const disabled = ifc.count === 0 && !active;
              return (
                <button
                  key={ifc.value}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...filters,
                      interfaces: toggleArrayValue(filters.interfaces, ifc.value),
                    })
                  }
                  className={cn(
                    "rounded-lg border px-2 py-1 text-[11px] font-mono",
                    active
                      ? "border-primary bg-primary/15 text-primary font-semibold"
                      : disabled
                        ? "border-border/50 text-muted/40 cursor-not-allowed"
                        : "border-border text-muted hover:text-text"
                  )}
                >
                  {ifc.label} ({ifc.count})
                </button>
              );
            })}
          </div>
        </div>
      </FilterSection>

      {/* Student & Maker Filters */}
      <FilterSection title="Student & Maker Friendly" defaultOpen={false}>
        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.beginnerFriendlyOnly}
              onChange={(e) =>
                onChange({ ...filters, beginnerFriendlyOnly: e.target.checked })
              }
              className="rounded border-border accent-primary"
            />
            <span>Beginner Friendly</span>
          </span>
          <span className="font-mono text-[11px] text-muted">{facets.beginnerCount}</span>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.noSolderingOnly}
              onChange={(e) =>
                onChange({ ...filters, noSolderingOnly: e.target.checked })
              }
              className="rounded border-border accent-primary"
            />
            <span>No Soldering Needed</span>
          </span>
          <span className="font-mono text-[11px] text-muted">{facets.noSolderingCount}</span>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.hasTutorialOnly}
              onChange={(e) =>
                onChange({ ...filters, hasTutorialOnly: e.target.checked })
              }
              className="rounded border-border accent-primary"
            />
            <span>Tutorial / Guide Available</span>
          </span>
          <span className="font-mono text-[11px] text-muted">{facets.tutorialCount}</span>
        </label>

        <label className="flex items-center justify-between gap-2 text-xs cursor-pointer">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={filters.verifiedOnly}
              onChange={(e) =>
                onChange({ ...filters, verifiedOnly: e.target.checked })
              }
              className="rounded border-border accent-primary"
            />
            <span className="flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-success" />
              Verified Specs Only
            </span>
          </span>
          <span className="font-mono text-[11px] text-muted">{facets.verifiedCount}</span>
        </label>
      </FilterSection>

      {/* Category-specific Motor / Battery filters */}
      {(isMotorCategory || facets.motorTypes.length > 0) && (
        <FilterSection title="Motor Type" defaultOpen={isMotorCategory}>
          <div className="flex flex-wrap gap-1.5">
            {facets.motorTypes.map((mt) => {
              const active = filters.motorTypes.includes(mt.value);
              return (
                <button
                  key={mt.value}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filters,
                      motorTypes: toggleArrayValue(filters.motorTypes, mt.value),
                    })
                  }
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11px] capitalize",
                    active
                      ? "border-primary bg-primary/15 text-primary font-semibold"
                      : "border-border text-muted hover:text-text"
                  )}
                >
                  {mt.label} ({mt.count})
                </button>
              );
            })}
          </div>
        </FilterSection>
      )}

      {isBatteryCategory && (
        <FilterSection title="Battery Capacity (mAh)" defaultOpen={true}>
          <div className="flex flex-wrap gap-1.5">
            {[1000, 2000, 2500].map((mah) => {
              const active = filters.minCapacityMah === mah;
              return (
                <button
                  key={mah}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filters,
                      minCapacityMah: active ? undefined : mah,
                    })
                  }
                  className={cn(
                    "rounded-lg border px-2 py-1 text-xs",
                    active
                      ? "border-primary bg-primary/15 text-primary font-semibold"
                      : "border-border text-muted hover:text-text"
                  )}
                >
                  {mah}+ mAh
                </button>
              );
            })}
          </div>
        </FilterSection>
      )}

      {facets.connectorTypes.length > 0 && (
        <FilterSection title="Connector Type" defaultOpen={false}>
          <div className="flex flex-wrap gap-1.5">
            {facets.connectorTypes.map((c) => {
              const active = filters.connectorTypes.includes(c.value);
              return (
                <button
                  key={c.value}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filters,
                      connectorTypes: toggleArrayValue(filters.connectorTypes, c.value),
                    })
                  }
                  className={cn(
                    "rounded-lg border px-2 py-1 text-[11px]",
                    active
                      ? "border-primary bg-primary/15 text-primary font-semibold"
                      : "border-border text-muted hover:text-text"
                  )}
                >
                  {c.label} ({c.count})
                </button>
              );
            })}
          </div>
        </FilterSection>
      )}
    </div>
  );
}
