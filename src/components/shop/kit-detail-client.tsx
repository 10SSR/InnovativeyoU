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
} from "lucide-react";
import type { Kit, KitItem, Product } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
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
}: {
  kit: Kit;
  items: KitItem[];
  swapCandidates: Product[];
}) {
  const router = useRouter();
  const addItem = useCartStore((s) => s.addItem);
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
  const [savingProject, setSavingProject] = useState(false);

  const activeItems = items
    .map((item) => ({
      item,
      product: selectedProducts[item.id] ?? item.products,
    }))
    .filter((entry): entry is { item: KitItem; product: Product } => Boolean(entry.product));

  const separateTotalPaise = activeItems.reduce(
    (sum, { item, product }) => sum + product.price_paise * item.quantity,
    0
  );
  const kitPricePaise = Math.round(
    separateTotalPaise * (1 - Number(kit.discount_percent) / 100)
  );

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
    let added = 0;
    for (const { item, product } of activeItems) {
      if (product.stock_qty <= 0) continue;
      addItem(
        {
          productId: product.id,
          slug: product.slug,
          name: product.name,
          sku: product.sku,
          pricePaise: product.price_paise,
          mrpPaise: product.mrp_paise,
          gstRate: Number(product.gst_rate),
          imageUrl: product.product_images?.[0]?.url ?? null,
          stockQty: product.stock_qty,
        },
        item.quantity
      );
      added++;
    }
    toast(`Added ${added} kit components to cart`, { type: "success" });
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
          category: kit.level,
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
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2">
            <Badge variant="primary" className="capitalize">
              {kit.level}
            </Badge>
            <Badge variant="accent">Save {Number(kit.discount_percent)}%</Badge>
            <span className="text-xs text-muted font-mono">Difficulty: {kit.difficulty}</span>
          </div>
          <h1 className="font-heading text-3xl font-bold">{kit.name}</h1>
          <p className="text-sm text-muted">{kit.description}</p>
        </div>

        <Card className="w-full sm:w-80">
          <CardContent className="pt-5 space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="text-xs text-muted">Separate parts</span>
              <span className="text-sm text-muted line-through font-mono">
                {formatINR(separateTotalPaise)}
              </span>
            </div>
            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium">Kit Bundle Price</span>
              <span className="font-heading text-2xl font-bold text-primary">
                {formatINR(kitPricePaise)}
              </span>
            </div>
            <Button onClick={handleAddKitToCart} className="w-full">
              <ShoppingCart className="h-4 w-4" />
              Add Kit to Cart
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={handleSaveAsProject}
              disabled={savingProject}
              className="w-full"
            >
              <FolderPlus className="h-4 w-4" />
              {savingProject ? "Creating Project..." : "Save as Project"}
            </Button>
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

      {/* Components & Swaps */}
      <Card>
        <CardHeader>
          <CardTitle>Included Components &amp; Customizations</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {activeItems.map(({ item, product }) => {
            const options = item.is_swappable
              ? swapCandidates.filter((p) => {
                  if (item.swap_group === "mcu") {
                    return p.product_electrical?.component_role === "mcu";
                  }
                  if (item.swap_group === "driver") {
                    return p.product_electrical?.component_role === "motor_driver";
                  }
                  return true;
                })
              : [];

            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-4 py-3.5 text-sm"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/products/${product.slug}`}
                      className="font-medium hover:text-primary"
                    >
                      {product.name}
                    </Link>
                    <Badge variant="default">Qty {item.quantity}</Badge>
                    {item.is_optional && <Badge variant="muted">Optional</Badge>}
                    {item.is_swappable && <Badge variant="ai">Swappable</Badge>}
                  </div>
                  <p className="text-xs text-muted font-mono">{product.sku}</p>
                </div>

                <div className="flex items-center gap-3">
                  {item.is_swappable && options.length > 1 && (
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
                          {opt.name} ({formatINR(opt.price_paise)})
                        </option>
                      ))}
                    </select>
                  )}
                  <span className="font-mono font-semibold w-20 text-right">
                    {formatINR(product.price_paise * item.quantity)}
                  </span>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
