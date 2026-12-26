"use client";

import Link from "next/link";
import { ShoppingCart, PackageCheck, AlertCircle, ListPlus } from "lucide-react";
import { useCartStore } from "@/stores/cart-store";
import { usePartsListStore } from "@/stores/parts-list-store";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { formatINR } from "@/lib/utils/format";
import { toast } from "@/components/ui/toast";
import type { ResolvedPartUsed } from "@/types/community";

export function PartsUsedPanel({
  parts,
  postId,
}: {
  parts: ResolvedPartUsed[];
  postId: string;
}) {
  const isShopLive = useIsShopLive();
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const addPartsItem = usePartsListStore((s) => s.addItem);

  if (!parts || parts.length === 0) return null;

  const availableInStock = parts.filter(
    (p) => p.available && p.productId && (p.stockQty ?? 0) > 0
  );

  const addSingleToPartsList = (part: ResolvedPartUsed) => {
    const id = part.productId || part.sku;
    addPartsItem({
      productId: id,
      slug: part.slug ?? "",
      name: part.name || part.sku,
      sku: part.sku,
      imageUrl: part.imageUrl ?? null,
      quantity: part.qty,
      notes: part.note ?? "",
    });
    toast(`Added ${part.qty} × ${part.name || part.sku} to your parts list`, { type: "success" });
  };

  const addAllToPartsList = () => {
    for (const part of parts) {
      const id = part.productId || part.sku;
      addPartsItem({
        productId: id,
        slug: part.slug ?? "",
        name: part.name || part.sku,
        sku: part.sku,
        imageUrl: part.imageUrl ?? null,
        quantity: part.qty,
        notes: part.note ?? "",
      });
    }
    toast(`Added ${parts.length} part(s) to your parts list`, { type: "success" });
  };

  const addSingle = (part: ResolvedPartUsed) => {
    if (!part.available || !part.productId || !part.slug || !part.name) return;
    addItem(
      {
        productId: part.productId,
        slug: part.slug,
        name: part.name,
        sku: part.sku,
        pricePaise: part.pricePaise ?? 0,
        mrpPaise: part.mrpPaise ?? part.pricePaise ?? 0,
        gstRate: part.gstRate ?? 18,
        imageUrl: part.imageUrl ?? null,
        stockQty: part.stockQty ?? 0,
      },
      part.qty
    );
    toast(`Added ${part.qty} × ${part.name} to cart`, { type: "success" });
    setDrawerOpen(true);
  };

  const addAll = () => {
    if (availableInStock.length === 0) return;
    for (const part of availableInStock) {
      if (!part.productId || !part.slug || !part.name) continue;
      addItem(
        {
          productId: part.productId,
          slug: part.slug,
          name: part.name,
          sku: part.sku,
          pricePaise: part.pricePaise ?? 0,
          mrpPaise: part.mrpPaise ?? part.pricePaise ?? 0,
          gstRate: part.gstRate ?? 18,
          imageUrl: part.imageUrl ?? null,
          stockQty: part.stockQty ?? 0,
        },
        part.qty
      );
    }
    toast(`Added ${availableInStock.length} part(s) to cart`, { type: "success" });
    setDrawerOpen(true);
  };

  return (
    <div
      className="mx-3 mb-3 rounded-xl border border-border bg-surface-2/60 p-3 sm:mx-4"
      data-testid={`community-parts-panel-${postId}`}
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-text">
          <PackageCheck className="h-4 w-4 text-accent" aria-hidden="true" />
          Parts used ({parts.length})
        </div>
        {isShopLive ? (
          availableInStock.length > 0 && (
            <button
              type="button"
              onClick={addAll}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-fg hover:opacity-90"
              data-testid={`community-parts-add-all-${postId}`}
            >
              <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
              Add all to cart
            </button>
          )
        ) : (
          <button
            type="button"
            onClick={addAllToPartsList}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-fg hover:opacity-90"
            data-testid={`community-parts-add-all-list-${postId}`}
          >
            <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
            Add all to my parts list
          </button>
        )}
      </div>

      <ul className="space-y-2">
        {parts.map((part) => {
          const inStock = part.available && (part.stockQty ?? 0) > 0;
          return (
            <li
              key={part.sku}
              className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface px-2.5 py-2 text-sm"
            >
              <div className="min-w-0 flex-1">
                {part.available && part.slug ? (
                  <Link
                    href={`/products/${part.slug}`}
                    className="block truncate font-medium text-text hover:underline"
                  >
                    {part.name}
                  </Link>
                ) : (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-muted">
                    <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    No longer available ({part.sku})
                  </span>
                )}
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>Qty: {part.qty}</span>
                  {isShopLive && part.available && typeof part.pricePaise === "number" && (
                    <span className="font-semibold text-text">
                      {formatINR(part.pricePaise)}
                    </span>
                  )}
                  {isShopLive ? (
                    part.available && (
                      <span className={inStock ? "text-success" : "text-warning"}>
                        {inStock ? "In stock" : "Out of stock"}
                      </span>
                    )
                  ) : (
                    <span className="text-amber-600 dark:text-amber-400">Coming soon</span>
                  )}
                </div>
                {part.note && (
                  <p className="mt-0.5 text-xs text-muted">Note: {part.note}</p>
                )}
              </div>

              {isShopLive ? (
                part.available && inStock && (
                  <button
                    type="button"
                    onClick={() => addSingle(part)}
                    className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-medium text-text hover:bg-bg"
                    aria-label={`Add ${part.name} to cart`}
                    data-testid={`community-part-add-${part.sku}`}
                  >
                    <ShoppingCart className="h-4 w-4 sm:mr-1" aria-hidden="true" />
                    <span className="hidden sm:inline">Add</span>
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={() => addSingleToPartsList(part)}
                  className="flex min-h-[36px] shrink-0 items-center justify-center gap-1 rounded-lg border border-border bg-surface-2 px-2.5 text-xs font-medium text-text hover:bg-bg"
                  aria-label={`Add ${part.name || part.sku} to my parts list`}
                  data-testid={`community-part-add-list-${part.sku}`}
                >
                  <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Add to list</span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-muted">
        {isShopLive
          ? "Prices and stock are pulled live from the InnovativeyoU catalogue."
          : "Our shop is coming soon. Add these parts to your personal parts list to track specs."}
      </p>
    </div>
  );
}
