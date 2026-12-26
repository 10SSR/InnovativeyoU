"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Bell,
  Cpu,
  ShoppingCart,
  Heart,
  Sparkles,
  CheckCircle2,
  HelpCircle,
  FileText,
  Star,
  AlertTriangle,
  ExternalLink,
} from "lucide-react";
import { CategoryIcon } from "./category-icon";
import type { Kit, Product } from "@/types/domain";
import { calculateDiscountPercent } from "@/lib/utils/format";
import { getDisplayPrice } from "@/lib/shop-mode";
import { useShopMode } from "@/components/shop/shop-mode-provider";
import { AddToPartsListButton } from "@/components/shop/add-to-parts-list-button";
import { NotifyMeForm } from "@/components/shop/notify-me-button";
import { ComingSoonBanner } from "@/components/shop/coming-soon-banner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { useCartStore } from "@/stores/cart-store";
import { toast } from "@/components/ui/toast";
import { ProductExtrasWidget } from "./product-extras-widget";

interface ReviewItem {
  id: string;
  rating: number;
  title: string | null;
  body: string;
  is_verified_purchase: boolean;
  created_at: string;
  profiles?: { full_name: string | null } | null;
}

export function ProductDetailClient({
  product,
  relations,
  usedInKits,
  initialReviews,
}: {
  product: Product;
  relations: { relation: string; related: Product }[];
  usedInKits: Kit[];
  initialReviews: ReviewItem[];
}) {
  const addItem = useCartStore((s) => s.addItem);
  const setDrawerOpen = useCartStore((s) => s.setDrawerOpen);

  const images = product.product_images ?? [];
  const [activeImage, setActiveImage] = useState(0);
  const [qty, setQty] = useState(1);

  const [reviews, setReviews] = useState<ReviewItem[]>(initialReviews);
  const [rating, setRating] = useState(5);
  const [revTitle, setRevTitle] = useState("");
  const [revBody, setRevBody] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const shopMode = useShopMode();
  const isLive = shopMode === "live";
  const displayPrice = getDisplayPrice(product, shopMode);
  const discount = displayPrice
    ? calculateDiscountPercent(displayPrice.mrpPaise, displayPrice.pricePaise)
    : 0;
  const inStock = isLive && displayPrice !== null && product.stock_qty > 0;
  const isComingSoon =
    !isLive || displayPrice === null || (!inStock && product.availability === "coming_soon");
  const elec = product.product_electrical;
  const [notifyEmail, setNotifyEmail] = useState("");
  const [notifying, setNotifying] = useState(false);
  const [notified, setNotified] = useState(false);

  const compatibles = relations.filter((r) => r.relation === "compatible_with" || r.relation === "accessory");
  const alternatives = relations.filter((r) => r.relation === "alternative");

  const handleAddToCart = () => {
    if (!inStock) return;
    addItem(
      {
        productId: product.id,
        slug: product.slug,
        name: product.name,
        sku: product.sku,
        pricePaise: product.price_paise,
        mrpPaise: product.mrp_paise,
        gstRate: Number(product.gst_rate),
        imageUrl: images[0]?.url ?? null,
        stockQty: product.stock_qty,
      },
      qty
    );
    toast("Added to cart", { description: `${qty} × ${product.name}`, type: "success" });
    setDrawerOpen(true);
  };

  const handleWishlist = async () => {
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
    if (res.ok) {
      toast(data.added ? "Saved to wishlist" : "Removed from wishlist", { type: "success" });
    }
  };

  const handleNotifyMe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifyEmail.trim()) return;
    setNotifying(true);
    try {
      const res = await fetch("/api/stock-notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: notifyEmail.trim(),
          productId: product.id,
          sku: product.sku,
          productName: product.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to subscribe");
      setNotified(true);
      setNotifyEmail("");
      toast("We'll notify you!", { description: data.message, type: "success" });
    } catch (err) {
      toast("Could not save notification", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setNotifying(false);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingReview(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          rating,
          title: revTitle || undefined,
          body: revBody,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setReviews((prev) => [data.review, ...prev.filter((r) => r.id !== data.review.id)]);
      setRevTitle("");
      setRevBody("");
      toast("Review published", { type: "success" });
    } catch (err) {
      toast("Could not post review", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="space-y-12">
      {/* Top Section: Gallery + Purchase Info */}
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-border bg-surface">
            {images[activeImage] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={images[activeImage].url}
                alt={images[activeImage].alt || product.name}
                className="h-full w-full object-contain p-4"
              />
            ) : (
              <CategoryIcon categoryId={product.category_id} className="h-24 w-24 text-muted/40" />
            )}
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto">
              {images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-xl border ${
                    idx === activeImage ? "border-primary" : "border-border"
                  } bg-surface`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.alt} className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            {product.categories && (
              <Link
                href={`/categories/${product.categories.slug}`}
                className="text-primary hover:underline"
              >
                {product.categories.name}
              </Link>
            )}
            <span>&bull;</span>
            <span>{product.brand}</span>
            <span>&bull;</span>
            <span className="font-mono">{product.sku}</span>
          </div>

          <h1 className="font-heading text-3xl font-bold">{product.name}</h1>
          <p className="text-sm text-muted leading-relaxed">
            {product.description_final ?? product.description}
          </p>

          {product.mains_caution && (
            <div className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-xs text-text">
              <AlertTriangle className="h-4 w-4 shrink-0 text-warning mt-0.5" />
              <div>
                <p className="font-semibold text-warning">Mains Voltage Safety Warning</p>
                <p className="text-muted mt-0.5">
                  This component can switch high-voltage AC loads. Ensure proper insulation,
                  observe load ratings, and disconnect mains power before wiring.
                </p>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-surface p-5 space-y-3" data-testid="product-buy-box">
            {isLive && displayPrice ? (
              <>
                <div className="flex flex-wrap items-baseline gap-3">
                  <span className="font-heading text-3xl font-bold">
                    {displayPrice.formatted}
                  </span>
                  {displayPrice.mrpFormatted && (
                    <span className="text-base text-muted line-through">
                      {displayPrice.mrpFormatted}
                    </span>
                  )}
                  {discount > 0 && <Badge variant="accent">{discount}% OFF</Badge>}
                </div>
                <p className="text-xs text-muted">
                  Inclusive of all taxes ({Number(product.gst_rate)}% GST) &bull; GST invoice provided
                </p>

                <div className="flex items-center gap-2">
                  {inStock ? (
                    <Badge variant={product.stock_qty <= 5 ? "warning" : "success"}>
                      {product.stock_qty <= 5 ? (
                        <>
                          <AlertTriangle className="h-3 w-3" /> Low Stock ({product.stock_qty} left)
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="h-3 w-3" /> In Stock ({product.stock_qty} units)
                        </>
                      )}
                    </Badge>
                  ) : (
                    <Badge variant="danger">Out of Stock</Badge>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <div className="flex items-center rounded-xl border border-border bg-bg">
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.max(1, q - 1))}
                      className="px-3 py-2 text-sm hover:text-primary"
                      aria-label="Decrease quantity"
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-mono text-sm">{qty}</span>
                    <button
                      type="button"
                      onClick={() => setQty((q) => Math.min(Math.max(1, product.stock_qty), q + 1))}
                      className="px-3 py-2 text-sm hover:text-primary"
                      aria-label="Increase quantity"
                    >
                      +
                    </button>
                  </div>

                  <Button onClick={handleAddToCart} disabled={!inStock} className="flex-1">
                    <ShoppingCart className="h-4 w-4" />
                    {inStock ? "Add to Cart" : isComingSoon ? "Coming soon" : "Out of Stock"}
                  </Button>

                  <Button type="button" variant="outline" size="icon" onClick={handleWishlist} aria-label="Save to wishlist">
                    <Heart className="h-4 w-4" />
                  </Button>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <ComingSoonBanner source={`product:${product.slug}`} />
                <div className="flex items-center gap-2">
                  <Badge variant="warning" data-testid="product-detail-coming-soon">
                    Coming soon
                  </Badge>
                  {product.categories?.name && (
                    <span className="text-xs text-muted">{product.categories.name}</span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <AddToPartsListButton
                    item={{
                      productId: product.id,
                      slug: product.slug,
                      name: product.name,
                      sku: product.sku,
                      category: product.categories?.name ?? null,
                      imageUrl: images[0]?.url ?? null,
                      specSummary: product.short_description || null,
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:opacity-90"
                  />
                  <Button type="button" variant="outline" size="icon" onClick={handleWishlist} aria-label="Save to wishlist">
                    <Heart className="h-4 w-4" />
                  </Button>
                </div>
                <div className="rounded-xl border border-border bg-bg p-3.5 space-y-2">
                  <p className="text-xs font-semibold flex items-center gap-1.5 text-text">
                    <Bell className="h-3.5 w-3.5 text-primary" />
                    Notify me when it&apos;s available
                  </p>
                  <NotifyMeForm
                    productIds={[product.id]}
                    defaultCategories={product.categories?.name ? [product.categories.name] : []}
                    source={`product:${product.slug}`}
                    compact
                  />
                </div>
              </div>
            )}

            {isLive && !inStock && (
              <form onSubmit={handleNotifyMe} className="rounded-xl border border-border bg-bg p-3 space-y-2">
                <p className="text-xs font-medium flex items-center gap-1.5">
                  <Bell className="h-3.5 w-3.5 text-primary" />
                  Notify me when available
                </p>
                {notified ? (
                  <p className="text-xs text-success">
                    Subscribed! We will email you as soon as this item is in stock.
                  </p>
                ) : (
                  <div className="flex gap-2">
                    <Input
                      type="email"
                      required
                      value={notifyEmail}
                      onChange={(e) => setNotifyEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="h-9 text-xs"
                    />
                    <Button type="submit" size="sm" variant="outline" disabled={notifying}>
                      {notifying ? "Saving..." : "Notify me"}
                    </Button>
                  </div>
                )}
              </form>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link href={`/assistant?product=${encodeURIComponent(product.slug)}`}>
                <Button variant="ai" size="sm" className="w-full">
                  <Sparkles className="h-3.5 w-3.5" />
                  Ask AI about this
                </Button>
              </Link>
              <Link href={`/compatibility?add=${encodeURIComponent(product.slug)}`}>
                <Button variant="outline" size="sm" className="w-full">
                  <Cpu className="h-3.5 w-3.5" />
                  Check Compatibility
                </Button>
              </Link>
            </div>
          </div>

          <ProductExtrasWidget product={product} />

          {product.applications?.length > 0 && (
            <div>
              <h2 className="font-heading text-sm font-semibold mb-2">Possible Applications</h2>
              <div className="flex flex-wrap gap-1.5">
                {product.applications.map((app) => (
                  <Badge key={app} variant="default">
                    {app}
                  </Badge>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Specs & Electrical Profile */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Technical Specifications</CardTitle>
          </CardHeader>
          <CardContent>
            {(product.product_specs ?? []).length === 0 ? (
              <p className="text-sm text-muted">
                No detailed spec rows recorded yet — verification status:{" "}
                <Badge variant="warning">Not Verified</Badge>
              </p>
            ) : (
              <div className="divide-y divide-border text-sm">
                {(product.product_specs ?? []).map((spec) => (
                  <div key={spec.id} className="flex items-center justify-between gap-4 py-2.5">
                    <span className="text-muted">{spec.key}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-medium">
                        {spec.value}
                        {spec.unit ? ` ${spec.unit}` : ""}
                      </span>
                      <Badge
                        variant={spec.verification_status === "verified" ? "success" : "warning"}
                      >
                        {spec.verification_status === "verified" ? (
                          <>
                            <CheckCircle2 className="h-3 w-3" /> Verified
                          </>
                        ) : (
                          <>
                            <HelpCircle className="h-3 w-3" /> Not Verified
                          </>
                        )}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Electrical &amp; Compatibility Profile</CardTitle>
            {elec && (
              <Badge variant={elec.verification_status === "verified" ? "success" : "warning"}>
                {elec.verification_status === "verified" ? "Verified" : "Not Verified"}
              </Badge>
            )}
          </CardHeader>
          <CardContent>
            {!elec ? (
              <p className="text-sm text-muted">
                Electrical profile not yet entered. Compatibility checks for this part will report{" "}
                <Badge variant="warning">Needs Checking</Badge>.
              </p>
            ) : (
              <div className="space-y-2 text-sm">
                <div className="flex justify-between py-1 border-b border-border/60">
                  <span className="text-muted">Role</span>
                  <span className="font-mono uppercase">{elec.component_role}</span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/60">
                  <span className="text-muted">Operating Voltage</span>
                  <span className="font-mono">
                    {elec.operating_voltage_min ?? "?"}V – {elec.operating_voltage_max ?? "?"}V
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/60">
                  <span className="text-muted">Logic Level</span>
                  <span className="font-mono">
                    {elec.logic_level_v ? `${elec.logic_level_v}V` : "N/A"}
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/60">
                  <span className="text-muted">Max / Typical Current</span>
                  <span className="font-mono">
                    {elec.max_current_ma ?? "?"} mA / {elec.typical_current_ma ?? "?"} mA
                  </span>
                </div>
                <div className="flex justify-between py-1 border-b border-border/60">
                  <span className="text-muted">Interfaces</span>
                  <span className="font-mono">{elec.interfaces.join(", ") || "None"}</span>
                </div>
                {elec.notes && (
                  <p className="pt-2 text-xs text-warning bg-warning/10 rounded-xl p-3 border border-warning/30">
                    {elec.notes}
                  </p>
                )}
              </div>
            )}

            {(product.product_documents ?? []).length > 0 && (
              <div className="mt-5 pt-4 border-t border-border">
                <h3 className="text-xs font-semibold uppercase text-muted mb-2">
                  Datasheets &amp; Guides
                </h3>
                <div className="space-y-1.5">
                  {(product.product_documents ?? []).map((doc) => (
                    <a
                      key={doc.id}
                      href={doc.storage_path}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between rounded-xl border border-border bg-bg px-3 py-2 text-xs hover:border-primary"
                    >
                      <span className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-primary" />
                        {doc.title}
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 text-muted" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Compatible / Alternatives / Used in Kits */}
      {(compatibles.length > 0 || alternatives.length > 0 || usedInKits.length > 0) && (
        <div className="grid gap-6 md:grid-cols-3">
          {compatibles.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Compatible &amp; Accessories</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {compatibles.map((r) => {
                  const rp = getDisplayPrice(r.related, shopMode);
                  return (
                    <Link
                      key={r.related.id}
                      href={`/products/${r.related.slug}`}
                      className="flex items-center justify-between rounded-xl border border-border bg-bg p-2.5 text-xs hover:border-primary"
                    >
                      <span className="font-medium truncate pr-2">{r.related.name}</span>
                      <span className="font-mono text-primary">
                        {rp ? rp.formatted : "Coming soon"}
                      </span>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          )}
          {alternatives.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Alternatives</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {alternatives.map((r) => {
                  const rp = getDisplayPrice(r.related, shopMode);
                  return (
                    <Link
                      key={r.related.id}
                      href={`/products/${r.related.slug}`}
                      className="flex items-center justify-between rounded-xl border border-border bg-bg p-2.5 text-xs hover:border-primary"
                    >
                      <span className="font-medium truncate pr-2">{r.related.name}</span>
                      <span className="font-mono text-primary">
                        {rp ? rp.formatted : "Coming soon"}
                      </span>
                    </Link>
                  );
                })}
              </CardContent>
            </Card>
          )}
          {usedInKits.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Included in Kits</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {usedInKits.map((k) => (
                  <Link
                    key={k.id}
                    href={`/kits/${k.slug}`}
                    className="block rounded-xl border border-border bg-bg p-2.5 text-xs hover:border-primary"
                  >
                    <p className="font-medium">{k.name}</p>
                    <p className="text-muted capitalize">{k.level} kit</p>
                  </Link>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {/* Reviews */}
      <Card>
        <CardHeader>
          <CardTitle>Maker Reviews ({reviews.length})</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-8 lg:grid-cols-2">
          <div className="space-y-3">
            {reviews.length === 0 ? (
              <p className="text-sm text-muted">No reviews yet. Be the first to review this part.</p>
            ) : (
              reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-border bg-bg p-4 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1 text-accent">
                      {Array.from({ length: rev.rating }).map((_, idx) => (
                        <Star key={idx} className="h-3.5 w-3.5 fill-current" />
                      ))}
                    </div>
                    {rev.is_verified_purchase && (
                      <Badge variant="success">Verified Purchase</Badge>
                    )}
                  </div>
                  {rev.title && <p className="text-sm font-semibold">{rev.title}</p>}
                  <p className="text-xs text-muted">{rev.body}</p>
                  <p className="text-[11px] text-muted">
                    By {rev.profiles?.full_name || "Maker"}
                  </p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleReviewSubmit} className="space-y-3 rounded-2xl border border-border bg-bg p-4">
            <h3 className="font-heading text-sm font-semibold">Write a Review</h3>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-muted">Rating:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`rounded-lg px-2 py-1 border ${
                    rating >= n ? "border-accent text-accent bg-accent/10" : "border-border text-muted"
                  }`}
                >
                  {n}★
                </button>
              ))}
            </div>
            <Input
              placeholder="Review title (optional)"
              value={revTitle}
              onChange={(e) => setRevTitle(e.target.value)}
            />
            <Textarea
              required
              minLength={5}
              placeholder="Share how this component performed in your project..."
              value={revBody}
              onChange={(e) => setRevBody(e.target.value)}
            />
            <Button type="submit" size="sm" disabled={submittingReview}>
              {submittingReview ? "Posting..." : "Post Review"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
