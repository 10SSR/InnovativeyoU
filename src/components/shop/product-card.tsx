"use client";

import Link from "next/link";
import { ShoppingCart, Heart, CheckCircle2, AlertTriangle, GitCompare } from "lucide-react";
import { CategoryIcon } from "./category-icon";
import type { Product } from "@/types/domain";
import { calculateDiscountPercent } from "@/lib/utils/format";
import { getDisplayPrice } from "@/lib/shop-mode";
import { useShopMode } from "@/components/shop/shop-mode-provider";
import { AddToPartsListButton } from "@/components/shop/add-to-parts-list-button";
import { NotifyMeButton } from "@/components/shop/notify-me-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCartStore } from "@/stores/cart-store";
import { useCompareStore } from "@/stores/compare-store";
import { toast } from "@/components/ui/toast";

export function ProductCard({ product }: { product: Product }) {
  const shopMode = useShopMode();
  const isLive = shopMode === "live";
  const displayPrice = getDisplayPrice(product, shopMode);
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const compareItems = useCompareStore((s) => s.items);
  const toggleCompare = useCompareStore((s) => s.toggleItem);
  const isCompared = compareItems.some((p) => p.id === product.id);

  const image = product.product_images?.[0];
  const discount = displayPrice ? calculateDiscountPercent(displayPrice.mrpPaise, displayPrice.pricePaise) : 0;
  const inStock = isLive && displayPrice !== null && product.stock_qty > 0;
  const isComingSoon = !isLive || displayPrice === null || (!inStock && product.availability === "coming_soon");
  const lowStock = inStock && product.stock_qty <= 5;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!inStock) return;
    addItem({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      sku: product.sku,
      pricePaise: product.price_paise,
      mrpPaise: product.mrp_paise,
      gstRate: Number(product.gst_rate),
      imageUrl: image?.url ?? null,
      stockQty: product.stock_qty,
    });
    toast("Added to cart", { description: product.name, type: "success" });
    setDrawerOpen(true);
  };

  const handleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault();
    try {
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id }),
      });
      if (res.status === 401) {
        toast("Sign in to save to wishlist", { type: "info" });
        return;
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast(data.added ? "Added to wishlist" : "Removed from wishlist", { type: "success" });
    } catch {
      toast("Could not update wishlist", { type: "error" });
    }
  };

  return (
    <div className="group flex flex-col justify-between rounded-2xl border border-border bg-surface p-4 transition-all hover:border-primary/50 hover:shadow-md">
      <Link href={`/products/${product.slug}`} className="block space-y-3">
        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image.url}
              alt={image.alt || product.name}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
              loading="lazy"
            />
          ) : (
            <CategoryIcon categoryId={product.category_id} className="h-12 w-12 text-muted/60" />
          )}

          {discount > 0 && (
            <Badge variant="accent" className="absolute left-2.5 top-2.5">
              {discount}% OFF
            </Badge>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              if (!isCompared && compareItems.length >= 4) {
                toast("You can compare up to 4 products", { type: "warning" });
                return;
              }
              toggleCompare(product);
            }}
            aria-label={`Compare ${product.name}`}
            title="Compare"
            className={`absolute ${isLive ? "right-12" : "right-2.5"} top-2.5 flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
              isCompared
                ? "border-primary bg-primary text-primary-fg"
                : "border-border bg-bg/80 text-muted hover:text-primary"
            }`}
          >
            <GitCompare className="h-4 w-4" />
          </button>

          {isLive && (
            <button
              type="button"
              onClick={handleWishlist}
              aria-label={`Save ${product.name} to wishlist`}
              className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-bg/80 text-muted hover:text-danger transition-colors"
            >
              <Heart className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2 text-xs text-muted">
            <span>{product.brand}</span>
            <span className="font-mono text-[11px]">{product.sku}</span>
          </div>
          <h3 className="font-heading text-base font-semibold leading-snug text-text line-clamp-2 group-hover:text-primary transition-colors">
            {product.name}
          </h3>
          <p className="text-xs text-muted line-clamp-2">{product.short_description}</p>
        </div>
      </Link>

      <div className="mt-4 space-y-3 pt-2 border-t border-border/60">
        {product.mains_caution && (
          <p className="flex items-center gap-1 text-[11px] font-medium text-warning">
            <AlertTriangle className="h-3 w-3 shrink-0" />
            Mains voltage caution required
          </p>
        )}
        <div className="flex items-baseline justify-between gap-2">
          {displayPrice ? (
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-heading text-lg font-bold text-text">
                  {displayPrice.formatted}
                </span>
                {displayPrice.mrpFormatted && (
                  <span className="text-xs text-muted line-through">
                    {displayPrice.mrpFormatted}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted">Inclusive of all taxes</p>
            </div>
          ) : (
            <Badge variant="warning" data-testid="product-coming-soon-badge">
              Coming soon
            </Badge>
          )}
          {isLive && displayPrice ? (
            inStock ? (
              <Badge variant={lowStock ? "warning" : "success"}>
                {lowStock ? (
                  <>
                    <AlertTriangle className="h-3 w-3" /> Only {product.stock_qty} left
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-3 w-3" /> In Stock
                  </>
                )}
              </Badge>
            ) : (
              <Badge variant="danger">Out of Stock</Badge>
            )
          ) : (
            <span className="text-[11px] text-muted">{product.categories?.name ?? ""}</span>
          )}
        </div>

        {isLive && displayPrice ? (
          <Button
            type="button"
            size="sm"
            className="w-full"
            disabled={!inStock}
            onClick={handleAddToCart}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            {inStock ? "Add to Cart" : isComingSoon ? "Coming soon" : "Out of Stock"}
          </Button>
        ) : (
          <div className="flex flex-col gap-1.5">
            <AddToPartsListButton
              compact
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition hover:opacity-90"
              item={{
                productId: product.id,
                slug: product.slug,
                name: product.name,
                sku: product.sku,
                category: product.categories?.name ?? null,
                imageUrl: image?.url ?? null,
                specSummary: product.short_description || null,
              }}
            />
            <NotifyMeButton
              productIds={[product.id]}
              defaultCategories={product.categories?.name ? [product.categories.name] : []}
              source="product-card"
              label="Notify me"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text transition hover:bg-surface-2"
            />
          </div>
        )}
      </div>
    </div>
  );
}
