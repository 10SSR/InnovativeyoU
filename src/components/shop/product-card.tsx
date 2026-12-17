"use client";

import Link from "next/link";
import { ShoppingCart, Heart, CheckCircle2, AlertTriangle, GitCompare } from "lucide-react";
import { CategoryIcon } from "./category-icon";
import type { Product } from "@/types/domain";
import { formatINR, calculateDiscountPercent } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useCartStore } from "@/stores/cart-store";
import { useCompareStore } from "@/stores/compare-store";
import { toast } from "@/components/ui/toast";

export function ProductCard({ product }: { product: Product }) {
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);
  const compareItems = useCompareStore((s) => s.items);
  const toggleCompare = useCompareStore((s) => s.toggleItem);
  const isCompared = compareItems.some((p) => p.id === product.id);

  const image = product.product_images?.[0];
  const discount = calculateDiscountPercent(product.mrp_paise, product.price_paise);
  const inStock = product.stock_qty > 0;
  const isComingSoon = !inStock && product.availability === "coming_soon";
  const lowStock = product.stock_qty > 0 && product.stock_qty <= 5;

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
            className={`absolute right-12 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg border transition-colors ${
              isCompared
                ? "border-primary bg-primary text-primary-fg"
                : "border-border bg-bg/80 text-muted hover:text-primary"
            }`}
          >
            <GitCompare className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleWishlist}
            aria-label={`Save ${product.name} to wishlist`}
            className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-bg/80 text-muted hover:text-danger transition-colors"
          >
            <Heart className="h-4 w-4" />
          </button>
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
          <div>
            <div className="flex items-baseline gap-2">
              <span className="font-heading text-lg font-bold text-text">
                {formatINR(product.price_paise)}
              </span>
              {product.mrp_paise > product.price_paise && (
                <span className="text-xs text-muted line-through">
                  {formatINR(product.mrp_paise)}
                </span>
              )}
            </div>
            <p className="text-[11px] text-muted">Inclusive of all taxes</p>
          </div>
          {inStock ? (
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
          ) : isComingSoon ? (
            <Badge variant="warning">Coming soon</Badge>
          ) : (
            <Badge variant="danger">Out of Stock</Badge>
          )}
        </div>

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
      </div>
    </div>
  );
}
