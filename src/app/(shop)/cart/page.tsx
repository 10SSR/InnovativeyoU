"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import {
  Trash2,
  Plus,
  Minus,
  Cpu,
  ArrowRight,
  Tag,
  ShoppingBag,
  Layers,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Undo2,
  Sparkles,
} from "lucide-react";
import { useCartStore, type CartItem } from "@/stores/cart-store";
import {
  computeCartPricing,
  detectMissingPartsInCart,
  getCartLineKey,
  getLineEffectiveUnitPaise,
} from "@/lib/cart/kit-groups";
import { formatINR } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

function CartPageRow({
  item,
  discountApplies,
  onUpdateQty,
  onRemove,
}: {
  item: CartItem;
  discountApplies: boolean;
  onUpdateQty: (key: string, q: number) => void;
  onRemove: (key: string) => void;
}) {
  const key = getCartLineKey(item);
  const unitPaise = getLineEffectiveUnitPaise(item, discountApplies);

  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-4">
      <div className="flex items-center gap-4 min-w-0">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
          {item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
          ) : (
            <Cpu className="h-7 w-7 text-muted" />
          )}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link
              href={`/products/${item.slug}`}
              className="font-heading font-semibold hover:text-primary block truncate"
            >
              {item.name}
            </Link>
            {item.kitId && item.kitIsRequired === false && (
              <Badge variant="muted" className="text-[10px]">
                Optional
              </Badge>
            )}
          </div>
          <p className="text-xs text-muted font-mono">
            {item.sku} &bull; {formatINR(unitPaise)} each
            {discountApplies && unitPaise < item.pricePaise && (
              <span className="ml-1.5 line-through">{formatINR(item.pricePaise)}</span>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateQty(key, item.quantity - 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-bg hover:bg-surface-2"
            aria-label="Decrease quantity"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="w-7 text-center font-mono text-sm">{item.quantity}</span>
          <button
            type="button"
            onClick={() => onUpdateQty(key, item.quantity + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-bg hover:bg-surface-2"
            aria-label="Increase quantity"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <span className="w-24 text-right font-mono font-semibold">
          {formatINR(unitPaise * item.quantity)}
        </span>

        <button
          type="button"
          onClick={() => onRemove(key)}
          className="text-muted hover:text-danger"
          aria-label={`Remove ${item.name}`}
        >
          <Trash2 className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

export default function CartPage() {
  const isShopLive = useIsShopLive();
  const router = useRouter();
  useEffect(() => {
    if (!isShopLive) {
      router.replace("/shop?notice=coming_soon");
    }
  }, [isShopLive, router]);

  const {
    items,
    lastRemovedItem,
    updateQuantity,
    removeItem,
    undoLastRemove,
    clearLastRemoved,
  } = useCartStore();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountPaise: number } | null>(
    null
  );
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const pricing = computeCartPricing(items);
  const missingParts = detectMissingPartsInCart(items);
  const couponDiscountPaise = appliedCoupon?.discountPaise ?? 0;
  const taxableAfterDiscount = Math.max(0, pricing.subtotalPaise - couponDiscountPaise);
  const shippingPaise = taxableAfterDiscount >= 149900 || items.length === 0 ? 0 : 7900;
  const totalPaise = taxableAfterDiscount + shippingPaise;

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponInput.trim()) return;
    setCheckingCoupon(true);
    try {
      const res = await fetch("/api/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: couponInput, subtotalPaise: pricing.subtotalPaise }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAppliedCoupon(data);
      toast(`Coupon ${data.code} applied!`, { type: "success" });
    } catch (err) {
      toast("Invalid coupon", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setCheckingCoupon(false);
    }
  };

  if (!isShopLive) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 text-center">
        <ShoppingBag className="h-12 w-12 text-muted/50 mb-3" />
        <h1 className="font-heading text-2xl font-bold">Our shop is coming soon</h1>
        <p className="mt-2 text-sm text-muted">
          You can browse parts and build your personal parts list now.
        </p>
        <div className="mt-6 flex gap-3">
          <Link href="/shop">
            <Button>Browse Parts</Button>
          </Link>
          <Link href="/parts-list">
            <Button variant="outline">My parts list</Button>
          </Link>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-2xl flex-col items-center justify-center px-4 text-center">
        <ShoppingBag className="h-12 w-12 text-muted/50 mb-3" />
        <h1 className="font-heading text-2xl font-bold">Your cart is empty</h1>
        <p className="mt-1 text-sm text-muted">
          Add components, project kits, or ask our AI assistant for a custom BOM.
        </p>
        <div className="mt-6 flex gap-3">
          <Link href="/categories">
            <Button>Browse Store</Button>
          </Link>
          <Link href="/kits">
            <Button variant="outline">Explore Kits</Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-3xl font-bold">Shopping Cart</h1>
        <Link href="/compatibility?from=cart">
          <Button variant="outline" size="sm">
            <Cpu className="h-4 w-4 text-primary" />
            Check Cart Compatibility
          </Button>
        </Link>
      </div>

      {lastRemovedItem && lastRemovedItem.kitId && lastRemovedItem.kitIsRequired && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
          <div className="flex items-center gap-2 text-warning">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <span>
              You removed <strong>{lastRemovedItem.name}</strong>, a required part of{" "}
              <strong>{lastRemovedItem.kitName}</strong>. This kit may not work without it.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={undoLastRemove}>
              <Undo2 className="h-3.5 w-3.5" />
              Undo Remove
            </Button>
            <Button size="sm" variant="ghost" onClick={clearLastRemoved}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* Missing Parts Alert */}
      {missingParts.length > 0 && (
        <div className="rounded-2xl border border-accent/40 bg-accent/10 p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-accent">
            <Sparkles className="h-4 w-4" />
            Missing Parts Check (Before Checkout)
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {missingParts.map((mp) => (
              <div
                key={mp.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-border bg-surface p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-text">{mp.title}</p>
                  <p className="text-muted mt-0.5">{mp.reason}</p>
                </div>
                <Link
                  href={`/search?q=${encodeURIComponent(mp.searchQuery)}`}
                  className="shrink-0 font-medium text-primary hover:underline"
                >
                  Find &rarr;
                </Link>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-4">
          {pricing.kitGroups.map((group) => {
            const collapsed = Boolean(collapsedGroups[group.kitGroupId]);
            return (
              <div
                key={group.kitGroupId}
                className="rounded-2xl border border-primary/35 bg-primary/5 p-4 space-y-3"
              >
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedGroups((prev) => ({
                      ...prev,
                      [group.kitGroupId]: !collapsed,
                    }))
                  }
                  className="flex w-full items-center justify-between gap-3 text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary shrink-0">
                      <Layers className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-heading text-base font-bold text-text truncate">
                          {group.kitName}
                        </span>
                        <Badge variant="primary">Bundle</Badge>
                        {group.discountApplied && group.discountPercent > 0 && (
                          <Badge variant="success">{group.discountPercent}% OFF</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted">
                        {group.items.length} editable components &bull; Group subtotal:{" "}
                        <strong className="text-text font-mono">
                          {formatINR(group.discountedSubtotalPaise)}
                        </strong>
                      </p>
                    </div>
                  </div>
                  {collapsed ? (
                    <ChevronDown className="h-5 w-5 text-muted" />
                  ) : (
                    <ChevronUp className="h-5 w-5 text-muted" />
                  )}
                </button>

                {group.discountInvalidReason && (
                  <div className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-warning flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{group.discountInvalidReason}</span>
                  </div>
                )}

                {!collapsed && (
                  <div className="space-y-2.5 pt-1">
                    {group.items.map((item) => (
                      <CartPageRow
                        key={getCartLineKey(item)}
                        item={item}
                        discountApplies={group.discountApplied}
                        onUpdateQty={updateQuantity}
                        onRemove={removeItem}
                      />
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          {pricing.standaloneItems.map((item) => (
            <CartPageRow
              key={getCartLineKey(item)}
              item={item}
              discountApplies={false}
              onUpdateQty={updateQuantity}
              onRemove={removeItem}
            />
          ))}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <Input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Coupon code (e.g. MAKER10)"
                aria-label="Coupon code"
              />
              <Button type="submit" variant="outline" disabled={checkingCoupon}>
                <Tag className="h-4 w-4" />
                Apply
              </Button>
            </form>

            <div className="space-y-2 text-sm border-t border-border pt-4">
              {pricing.kitSavingsPaise > 0 && (
                <div className="flex justify-between text-success">
                  <span>Kit Bundle Savings</span>
                  <span>−{formatINR(pricing.kitSavingsPaise)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted">Subtotal</span>
                <span>{formatINR(pricing.subtotalPaise)}</span>
              </div>
              {couponDiscountPaise > 0 && (
                <div className="flex justify-between text-success">
                  <span>Coupon ({appliedCoupon?.code})</span>
                  <span>−{formatINR(couponDiscountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted">Included GST</span>
                <span>{formatINR(pricing.includedGstPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Shipping</span>
                <span>{shippingPaise === 0 ? "FREE" : formatINR(shippingPaise)}</span>
              </div>
              <div className="flex justify-between border-t border-border pt-3 font-heading text-lg font-bold">
                <span>Total</span>
                <span>{formatINR(totalPaise)}</span>
              </div>
            </div>

            <Link href="/checkout" className="block">
              <Button className="w-full" size="lg">
                Proceed to Checkout
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
