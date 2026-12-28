"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Layers, ArrowRight, Wrench, Clock, PlusCircle } from "lucide-react";
import type { Kit, KitItem } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { ComingSoonBanner } from "@/components/shop/coming-soon-banner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function KitsCatalogueClient({
  kits,
}: {
  kits: (Kit & { kit_items: KitItem[] })[];
}) {
  const isShopLive = useIsShopLive();
  const [projectType, setProjectType] = useState<string>("all");
  const [level, setLevel] = useState<string>("all");
  const [sizeClass, setSizeClass] = useState<string>("all");
  const [tier, setTier] = useState<string>("all");
  const [noSolderOnly, setNoSolderOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(true);
  const [maxBudgetPaise, setMaxBudgetPaise] = useState<number | undefined>(undefined);

  const projectTypes = useMemo(
    () => Array.from(new Set(kits.map((k) => k.projectType).filter((x): x is string => Boolean(x)))).sort(),
    [kits]
  );

  const filtered = useMemo(() => {
    return kits.filter((k) => {
      if (projectType !== "all" && k.projectType !== projectType) return false;
      if (level !== "all" && k.level !== level) return false;
      if (sizeClass !== "all" && (k.sizeClass ?? "any") !== sizeClass) return false;
      if (tier !== "all" && (k.performanceTier ?? "standard") !== tier) return false;
      if (noSolderOnly && k.solderingRequired !== false) return false;
      if (inStockOnly && k.in_stock === false) return false;
      if (maxBudgetPaise !== undefined && (k.computed_price_paise ?? 0) > maxBudgetPaise) {
        return false;
      }
      return true;
    });
  }, [kits, projectType, level, sizeClass, tier, noSolderOnly, inStockOnly, maxBudgetPaise]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold">Complete Project Kits</h1>
          <p className="mt-1 text-sm text-muted">
            Ready-to-build bundles of real catalogue parts. Add in one click, or build your own from scratch.
          </p>
        </div>
        <Link href="/kits/build">
          <Button>
            <PlusCircle className="h-4 w-4" />
            Build Your Own Kit
          </Button>
        </Link>
      </div>

      {/* Kit Filter Bar */}
      <div className="rounded-2xl border border-border bg-surface p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Project type"
            value={projectType}
            onChange={(e) => setProjectType(e.target.value)}
            className="h-9 rounded-xl border border-border bg-bg px-3 text-xs text-text capitalize"
          >
            <option value="all">All Project Types</option>
            {projectTypes.map((pt) => (
              <option key={pt} value={pt} className="capitalize">
                {pt}
              </option>
            ))}
          </select>

          <select
            aria-label="Difficulty level"
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            className="h-9 rounded-xl border border-border bg-bg px-3 text-xs text-text capitalize"
          >
            <option value="all">All Levels</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>

          <select
            aria-label="Build size class"
            value={sizeClass}
            onChange={(e) => setSizeClass(e.target.value)}
            className="h-9 rounded-xl border border-border bg-bg px-3 text-xs text-text capitalize"
          >
            <option value="all">All Sizes</option>
            <option value="micro">Micro</option>
            <option value="small">Small</option>
            <option value="medium">Medium</option>
            <option value="large">Large</option>
          </select>

          <select
            aria-label="Performance tier"
            value={tier}
            onChange={(e) => setTier(e.target.value)}
            className="h-9 rounded-xl border border-border bg-bg px-3 text-xs text-text capitalize"
          >
            <option value="all">All Tiers</option>
            <option value="basic">Basic</option>
            <option value="standard">Standard</option>
            <option value="pro">Pro</option>
          </select>

          {isShopLive && (
            <select
              aria-label="Budget"
              value={maxBudgetPaise ?? ""}
              onChange={(e) =>
                setMaxBudgetPaise(e.target.value ? Number(e.target.value) : undefined)
              }
              className="h-9 rounded-xl border border-border bg-bg px-3 text-xs text-text"
            >
              <option value="">Any Budget</option>
              <option value="100000">Under ₹1,000</option>
              <option value="250000">Under ₹2,500</option>
              <option value="500000">Under ₹5,000</option>
            </select>
          )}

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={noSolderOnly}
              onChange={(e) => setNoSolderOnly(e.target.checked)}
              className="rounded border-border accent-primary"
            />
            <span>No Soldering</span>
          </label>

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="rounded border-border accent-primary"
            />
            <span>In Stock Only</span>
          </label>
        </div>
        <p className="text-xs text-muted">
          Showing <strong className="text-text">{filtered.length}</strong> of {kits.length} kits
        </p>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-10 text-center space-y-3">
          <p className="font-heading text-lg font-semibold">No kits match those filters</p>
          <p className="text-sm text-muted">
            Try clearing some filters or build your own custom kit from compatible parts.
          </p>
          <div className="flex justify-center gap-3">
            <Button
              variant="outline"
              onClick={() => {
                setProjectType("all");
                setLevel("all");
                setSizeClass("all");
                setTier("all");
                setNoSolderOnly(false);
                setInStockOnly(false);
                setMaxBudgetPaise(undefined);
              }}
            >
              Reset Filters
            </Button>
            <Link href="/kits/build">
              <Button>Build Your Own Kit</Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((kit) => (
            <Card
              key={kit.id}
              className="flex flex-col justify-between hover:border-primary/50 transition-colors"
            >
              <CardHeader>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge variant="primary" className="capitalize">
                    {kit.level}
                  </Badge>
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
                  {kit.ageRange && <Badge variant="muted">{kit.ageRange}</Badge>}
                  {Number(kit.discount_percent) > 0 && (
                    <Badge variant="success">Save {Number(kit.discount_percent)}%</Badge>
                  )}
                </div>
                <CardTitle className="mt-3 flex items-center gap-2">
                  <Layers className="h-5 w-5 text-primary shrink-0" />
                  <span>{kit.name}</span>
                </CardTitle>
                <CardDescription className="line-clamp-2">{kit.description}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  <span>{kit.kit_items?.length ?? 0} parts</span>
                  {kit.estimatedBuildTime && (
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {kit.estimatedBuildTime}
                    </span>
                  )}
                  {kit.solderingRequired === false && (
                    <span className="inline-flex items-center gap-1 text-success">
                      <Wrench className="h-3 w-3" />
                      No solder
                    </span>
                  )}
                </div>

                <div className="flex items-baseline justify-between border-t border-border/60 pt-3">
                  {isShopLive ? (
                    <>
                      <div>
                        <span className="font-heading text-xl font-bold text-text">
                          {formatINR(kit.computed_price_paise ?? 0)}
                        </span>
                        {(kit.computed_separate_paise ?? 0) > (kit.computed_price_paise ?? 0) && (
                          <span className="ml-2 text-xs text-muted line-through">
                            {formatINR(kit.computed_separate_paise ?? 0)}
                          </span>
                        )}
                      </div>
                      <span className={`text-xs ${kit.in_stock ? "text-success" : "text-warning"}`}>
                        {kit.in_stock ? "In Stock" : "Partial Stock"}
                      </span>
                    </>
                  ) : (
                    <Badge variant="warning">Coming soon</Badge>
                  )}
                </div>

                <Link href={`/kits/${kit.slug}`} className="block">
                  <Button className="w-full" variant="outline">
                    Customize &amp; View Kit
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
