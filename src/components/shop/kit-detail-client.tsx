"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShoppingCart,
  FolderPlus,
  Cpu,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Sparkles,
  Clock,
  ShieldAlert,
  BookOpen,
  Scale,
  Wrench,
  Bell,
  FileText,
} from "lucide-react";
import type { Kit, KitItem, Product } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { evaluateCompatibility } from "@/lib/compat/engine";
import { useCartStore } from "@/stores/cart-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

export function KitDetailClient({
  kit,
  items,
  swapCandidates,
  familyVariants = [],
}: {
  kit: Kit;
  items: KitItem[];
  swapCandidates: Product[];
  familyVariants?: Kit[];
}) {
  const router = useRouter();
  const addKit = useCartStore((s) => s.addKit);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const [selectedProducts, setSelectedProducts] = useState<Record<string, Product>>(() => {
    const map: Record<string, Product> = {};
    for (const item of items) {
      if (item.products) {
        map[item.id] = item.products;
      }
    }
    return map;
  });
  const [excludedOptionalIds, setExcludedOptionalIds] = useState<Set<string>>(new Set());
  const [savingProject, setSavingProject] = useState(false);
  const [notified, setNotified] = useState(false);

  const activeItems = items
    .filter((item) => !excludedOptionalIds.has(item.id))
    .map((item) => ({
      item,
      product: selectedProducts[item.id] ?? item.products,
    }))
    .filter((entry): entry is { item: KitItem; product: Product } => Boolean(entry.product));

  const isShopLive = useIsShopLive();
  const hasPlaceholderRequired = !isShopLive || activeItems.some(
    ({ item, product }) =>
      !item.is_optional &&
      (Boolean(product.is_placeholder) ||
        product.availability === "coming_soon" ||
        !Number.isFinite(product.price_paise) ||
        product.price_paise <= 0)
  );

  const separateTotalPaise = hasPlaceholderRequired
    ? 0
    : activeItems.reduce((sum, { item, product }) => sum + product.price_paise * item.quantity, 0);
  const discountPercent = Number(kit.bundleDiscountPercent ?? kit.discount_percent ?? 0);
  const kitPricePaise = hasPlaceholderRequired
    ? 0
    : Math.round(separateTotalPaise * (1 - discountPercent / 100));
  const savingsPaise = Math.max(0, separateTotalPaise - kitPricePaise);
  const totalWeightG = activeItems.reduce(
    (sum, { item, product }) => sum + (product.attributes?.weight_g ?? 0) * item.quantity,
    0
  );

  const outOfStockRequired = activeItems.filter(
    ({ item, product }) => !item.is_optional && product.stock_qty < item.quantity
  );
  const isBuyable = !hasPlaceholderRequired && outOfStockRequired.length === 0 && kitPricePaise > 0;

  const droneWeightClass = (() => {
    if (kit.projectType !== "drone") return null;
    const w = kit.totalWeightG ?? totalWeightG;
    if (!kit.weightVerified || !w || w <= 0) {
      return "Weight class depends on your final build";
    }
    if (w <= 250) return `Nano class (${Math.round(w)}g verified, up to 250g)`;
    if (w <= 2000) return `Micro class (${Math.round(w)}g verified, >250g to 2kg)`;
    return `Small class (${Math.round(w)}g verified, >2kg)`;
  })();

  const handleNotifyMe = async () => {
    setNotified(true);
    try {
      await fetch("/api/alerts/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kitId: kit.id, kitSlug: kit.slug, kitName: kit.name }),
      });
    } catch {
      // non-blocking
    }
    toast("We'll notify you when all parts are in stock", { description: kit.name, type: "success" });
  };

  const compatReport = evaluateCompatibility(
    activeItems.map(({ item, product }) => ({
      id: product.id,
      slug: product.slug,
      name: product.name,
      quantity: item.quantity,
      electrical: product.product_electrical ?? null,
    }))
  );

  const handleAddKitToCart = () => {
    const inStockEntries = activeItems.filter(({ product }) => product.stock_qty > 0);
    if (inStockEntries.length === 0) {
      toast("No in-stock items to add", { type: "warning" });
      return;
    }

    const requiredProductIds = activeItems
      .filter(({ item }) => !item.is_optional)
      .map(({ product }) => product.id);

    addKit({
      kitId: kit.id,
      kitName: kit.name,
      kitImageUrl: kit.image_url ?? kit.images?.[0] ?? null,
      discountPercent,
      requiredProductIds,
      items: inStockEntries.map(({ item, product }) => ({
        productId: product.id,
        slug: product.slug,
        name: product.name,
        sku: product.sku,
        pricePaise: product.price_paise,
        mrpPaise: product.mrp_paise,
        gstRate: Number(product.gst_rate ?? 18),
        imageUrl: product.product_images?.[0]?.url ?? null,
        stockQty: product.stock_qty,
        quantity: item.quantity,
        kitIsRequired: !item.is_optional,
        kitSwappable: item.is_swappable,
        kitSwapGroup: item.swap_group,
      })),
    });

    toast(`Added ${kit.name} (${inStockEntries.length} parts) to cart`, { type: "success" });
    setDrawerOpen(true);
  };

  const handleSaveAsProject = async () => {
    setSavingProject(true);
    try {
      const res = await fetch("/api/workspace/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${kit.name} Build`,
          description: kit.description,
          category: kit.projectType ?? kit.level,
          items: activeItems.map(({ item, product }) => ({
            productId: product.id,
            quantity: item.quantity,
          })),
        }),
      });
      if (res.status === 401) {
        router.push(`/sign-in?next=/kits/${kit.slug}`);
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast("Saved as workspace project!", { type: "success" });
      router.push(`/workspace/${data.project.id}`);
    } catch (err) {
      toast("Could not save project", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSavingProject(false);
    }
  };

  const verdictBadge = {
    verified: { label: "Verified Compatible", variant: "success" as const, Icon: CheckCircle2 },
    possible: { label: "Possible (Check Notes)", variant: "warning" as const, Icon: AlertTriangle },
    needs_checking: { label: "Needs Checking", variant: "muted" as const, Icon: HelpCircle },
    incompatible: { label: "Incompatible Swap", variant: "danger" as const, Icon: XCircle },
  }[compatReport.overallVerdict];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-6">
        <div className="space-y-3 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary" className="capitalize">
              {kit.level}
            </Badge>
            {kit.performanceTier && (
              <Badge variant="accent" className="capitalize">
                {kit.performanceTier} Tier
              </Badge>
            )}
            {kit.sizeClass && kit.sizeClass !== "any" && (
              <Badge variant="muted" className="capitalize">
                {kit.sizeClass} Size
              </Badge>
            )}
            {kit.ageRange && <Badge variant="muted">Ages {kit.ageRange}</Badge>}
            {kit.solderingRequired === false && (
              <Badge variant="success">No Soldering Needed</Badge>
            )}
            {isShopLive && discountPercent > 0 && (
              <Badge variant="accent">Save {discountPercent}%</Badge>
            )}
            <span className="text-xs text-muted font-mono">Difficulty: {kit.difficulty}</span>
          </div>

          <h1 className="font-heading text-3xl font-bold">{kit.name}</h1>
          <p className="text-sm text-muted">{kit.description}</p>

          <div className="flex flex-wrap items-center gap-4 text-xs text-muted">
            {kit.estimatedBuildTime && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-primary" />
                Build time: <strong className="text-text">{kit.estimatedBuildTime}</strong>
              </span>
            )}
            {totalWeightG > 0 && (
              <span className="inline-flex items-center gap-1">
                <Scale className="h-3.5 w-3.5 text-primary" />
                Est. weight: <strong className="text-text">{totalWeightG}g</strong>
              </span>
            )}
            <span className="inline-flex items-center gap-1">
              <Wrench className="h-3.5 w-3.5 text-primary" />
              {kit.solderingRequired ? "Soldering required" : "Solderless / plug-and-play"}
            </span>
          </div>

          {/* Tier / Size Variant Switcher */}
          {familyVariants.length > 1 && (
            <div className="pt-2 space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">
                Choose Tier / Size Variant
              </p>
              <div className="flex flex-wrap gap-2">
                {familyVariants.map((v) => {
                  const active = v.slug === kit.slug;
                  return (
                    <Link
                      key={v.id}
                      href={`/kits/${v.slug}`}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-border bg-surface text-muted hover:border-primary/50 hover:text-text"
                      }`}
                    >
                      <span className="capitalize">{v.performanceTier ?? v.level}</span>
                      {v.sizeClass && v.sizeClass !== "any" ? ` (${v.sizeClass})` : ""}
                      {isShopLive && v.computed_price_paise
                        ? ` • ${formatINR(v.computed_price_paise)}`
                        : ""}
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <Card className="w-full sm:w-84">
          <CardContent className="pt-5 space-y-3">
            {hasPlaceholderRequired ? (
              <div className="space-y-1">
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">Availability</span>
                  <Badge variant="warning">Coming soon</Badge>
                </div>
                <p className="text-xs text-muted">
                  {isShopLive
                    ? "One or more required parts are being sourced. Price will appear automatically once all parts have verified supplier pricing & stock."
                    : "Our shop is coming soon. You can view every part in this kit and save them to your personal parts list."}
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-muted">Buying separately</span>
                  <span className="text-sm text-muted line-through font-mono">
                    {formatINR(separateTotalPaise)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium">Complete Kit Price</span>
                  <span className="font-heading text-2xl font-bold text-primary">
                    {formatINR(kitPricePaise)}
                  </span>
                </div>
                {savingsPaise > 0 && (
                  <p className="text-xs text-success text-right font-medium">
                    You save {formatINR(savingsPaise)} ({discountPercent}% bundle discount)
                  </p>
                )}
              </>
            )}

            {!hasPlaceholderRequired && outOfStockRequired.length > 0 && (
              <div className="rounded-xl border border-warning/40 bg-warning/10 p-2.5 text-xs text-warning">
                Out of stock: {outOfStockRequired.map((e) => e.product.name).join(", ")}. Swap or request restock alert.
              </div>
            )}

            {isBuyable ? (
              <Button onClick={handleAddKitToCart} className="w-full" size="lg">
                <ShoppingCart className="h-4 w-4" />
                Add Complete Kit to Cart
              </Button>
            ) : (
              <Button
                type="button"
                variant="secondary"
                onClick={() => void handleNotifyMe()}
                disabled={notified}
                className="w-full"
                size="lg"
              >
                <Bell className="h-4 w-4" />
                {notified ? "Notification Requested" : "Notify me when available"}
              </Button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSaveAsProject}
                disabled={savingProject}
              >
                <FolderPlus className="h-3.5 w-3.5" />
                {savingProject ? "Saving..." : "Save Project"}
              </Button>
              <Link href={`/assistant?q=${encodeURIComponent(`Help me build and customize the ${kit.name}`)}`}>
                <Button type="button" variant="ai" size="sm" className="w-full">
                  <Sparkles className="h-3.5 w-3.5" />
                  Ask AI
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Live Compatibility Re-Check Banner */}
      <div className="rounded-2xl border border-border bg-surface p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Cpu className="h-5 w-5 text-primary" />
          <div>
            <p className="text-sm font-semibold">Live Kit Compatibility Check</p>
            <p className="text-xs text-muted">{compatReport.summary}</p>
          </div>
        </div>
        <Badge variant={verdictBadge.variant}>
          <verdictBadge.Icon className="h-3.5 w-3.5" />
          {verdictBadge.label}
        </Badge>
      </div>

      {/* Components & Customizations */}
      <Card>
        <CardHeader>
          <CardTitle>Included Components &amp; Customizations ({activeItems.length} parts)</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {items.map((item) => {
            const isExcluded = excludedOptionalIds.has(item.id);
            const product = selectedProducts[item.id] ?? item.products;
            if (!product) return null;

            const options = item.is_swappable
              ? swapCandidates.filter((p) => {
                  if (item.allowed_alternatives && item.allowed_alternatives.length > 0) {
                    return item.allowed_alternatives.includes(p.id) || p.id === product.id;
                  }
                  if (item.swap_group === "mcu") {
                    return p.product_electrical?.component_role === "mcu";
                  }
                  if (item.swap_group === "driver") {
                    return p.product_electrical?.component_role === "motor_driver";
                  }
                  return p.category_id === product.category_id;
                })
              : [];

            return (
              <div
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-4 py-3.5 text-sm ${
                  isExcluded ? "opacity-50" : ""
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
                    {product.product_images?.[0]?.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.product_images[0].url}
                        alt={product.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <Cpu className="h-5 w-5 text-muted" />
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        href={`/products/${product.slug}`}
                        className="font-medium hover:text-primary"
                      >
                        {product.name}
                      </Link>
                      <Badge variant="default">Qty {item.quantity}</Badge>
                      {item.role && (
                        <Badge variant="muted" className="capitalize">
                          {item.role}
                        </Badge>
                      )}
                      {item.is_optional ? (
                        <Badge variant="muted">Optional</Badge>
                      ) : (
                        <Badge variant="primary">Required</Badge>
                      )}
                      {item.is_swappable && <Badge variant="ai">Swappable</Badge>}
                    </div>
                    <p className="text-xs text-muted font-mono">
                      {product.sku} &bull;{" "}
                      {!isShopLive ? (
                        <span className="text-warning">Coming soon</span>
                      ) : product.stock_qty >= item.quantity ? (
                        <span className="text-success">In stock ({product.stock_qty})</span>
                      ) : (
                        <span className="text-danger">Out of stock</span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {item.is_optional && (
                    <button
                      type="button"
                      onClick={() => {
                        setExcludedOptionalIds((prev) => {
                          const next = new Set(prev);
                          if (next.has(item.id)) next.delete(item.id);
                          else next.add(item.id);
                          return next;
                        });
                      }}
                      className="rounded-lg border border-border px-2.5 py-1 text-xs hover:border-primary"
                    >
                      {isExcluded ? "Include" : "Remove"}
                    </button>
                  )}

                  {item.is_swappable && options.length > 1 && !isExcluded && (
                    <select
                      value={product.id}
                      onChange={(e) => {
                        const chosen = options.find((o) => o.id === e.target.value);
                        if (chosen) {
                          setSelectedProducts((prev) => ({ ...prev, [item.id]: chosen }));
                        }
                      }}
                      aria-label={`Swap ${product.name}`}
                      className="h-9 rounded-xl border border-border bg-bg px-2.5 text-xs"
                    >
                      {options.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {isShopLive ? `${opt.name} (${formatINR(opt.price_paise)})` : opt.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <span className="font-mono font-semibold w-24 text-right text-xs">
                    {isExcluded
                      ? "—"
                      : isShopLive
                        ? formatINR(product.price_paise * item.quantity)
                        : "Coming soon"}
                  </span>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {/* Learning Outcomes, Safety & Guide */}
      <div className="grid gap-6 md:grid-cols-2">
        {kit.learningOutcomes && kit.learningOutcomes.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-primary" />
                What You&apos;ll Learn
              </CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="space-y-2 text-sm text-muted">
                {kit.learningOutcomes.map((outcome, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                    <span>{outcome}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}

        {kit.safetyNotes && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-warning" />
                Safety &amp; Supervision Notes
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <p className="text-sm text-muted leading-relaxed">{kit.safetyNotes}</p>
              {kit.safetyNotesList && kit.safetyNotesList.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-muted space-y-1">
                  {kit.safetyNotesList.map((n, i) => (
                    <li key={i}>{n}</li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>

      {/* Included / Not Included Checklist */}
      {((kit.includedChecklist && kit.includedChecklist.length > 0) ||
        (kit.notIncludedChecklist && kit.notIncludedChecklist.length > 0)) && (
        <div className="grid gap-6 md:grid-cols-2">
          {kit.includedChecklist && kit.includedChecklist.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Included in this Kit</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1.5 text-sm text-muted">
                  {kit.includedChecklist.map((entry, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 text-success shrink-0 mt-0.5" />
                      <span>{entry}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
          {kit.notIncludedChecklist && kit.notIncludedChecklist.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Not Included (Check Before Building)</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="space-y-1.5 text-sm text-muted">
                  {kit.notIncludedChecklist.map((entry, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <XCircle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
                      <span>{entry}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Drone Compliance & Weight Class Notice */}
      {kit.projectType === "drone" && (
        <Card className="border-warning/40 bg-warning/5">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-warning" />
              Drone Weight Class &amp; India Compliance Notice
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-muted leading-relaxed">
            <p>
              <strong className="text-text">Weight classification:</strong> {droneWeightClass}
            </p>
            <p>
              Check current DGCA rules on the{" "}
              <strong className="text-text">Digital Sky</strong> platform before flying: registration/UIN
              requirements apply based on final all-up weight, and flights must respect green/yellow/red
              no-fly zones. Always follow LiPo charging &amp; fire-safe storage practices.
            </p>
            {kit.legalNotes && kit.legalNotes.length > 0 && (
              <ul className="list-disc pl-5 space-y-1">
                {kit.legalNotes.map((ln, i) => (
                  <li key={i}>{ln}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Project Report Starter & Viva Questions */}
      {(kit.projectReportStarter || (kit.vivaQuestions && kit.vivaQuestions.length > 0)) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Project Report Starter &amp; Viva Questions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm text-muted">
            {kit.projectReportStarter && (
              <div className="whitespace-pre-line">{kit.projectReportStarter}</div>
            )}
            {kit.vivaQuestions && kit.vivaQuestions.length > 0 && (
              <div className="space-y-2">
                <p className="font-semibold text-text">Sample Viva Questions</p>
                <div className="space-y-2">
                  {kit.vivaQuestions.map((vq, i) => (
                    <div key={i} className="rounded-xl border border-border bg-surface-2 p-3">
                      <p className="font-medium text-text text-xs">Q{i + 1}: {vq.q}</p>
                      <p className="mt-1 text-xs text-muted">{vq.a}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {(kit.guideContent || kit.tutorialUrl) && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Build Guide &amp; Tutorial</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm text-muted">
            {kit.guideContent && <p className="whitespace-pre-line">{kit.guideContent}</p>}
            {kit.tutorialUrl && (
              <a
                href={kit.tutorialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-block text-primary font-medium hover:underline"
              >
                Open full wiring &amp; code tutorial &rarr;
              </a>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
