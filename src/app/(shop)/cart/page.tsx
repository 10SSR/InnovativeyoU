"use client";

import { useState } from "react";
import Link from "next/link";
import { Trash2, Plus, Minus, Cpu, ArrowRight, Tag, ShoppingBag } from "lucide-react";
import { useCartStore } from "@/stores/cart-store";
import { formatINR } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

export default function CartPage() {
  const { items, updateQuantity, removeItem } = useCartStore();
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountPaise: number } | null>(
    null
  );
  const [checkingCoupon, setCheckingCoupon] = useState(false);

  const subtotalPaise = items.reduce((sum, i) => sum + i.pricePaise * i.quantity, 0);
  const discountPaise = appliedCoupon?.discountPaise ?? 0;
  const taxableAfterDiscount = Math.max(0, subtotalPaise - discountPaise);
  // Prices are GST-inclusive; compute included GST portion for transparency
  const includedGstPaise = items.reduce((sum, i) => {
    const lineTotal = i.pricePaise * i.quantity;
    const gstPart = lineTotal - Math.round(lineTotal / (1 + i.gstRate / 100));
    return sum + gstPart;
  }, 0);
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
        body: JSON.stringify({ code: couponInput, subtotalPaise }),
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
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <h1 className="font-heading text-3xl font-bold">Shopping Cart</h1>
        <Link href="/compatibility?from=cart">
          <Button variant="outline" size="sm">
            <Cpu className="h-4 w-4 text-primary" />
            Check Cart Compatibility
          </Button>
        </Link>
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.productId}
              className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-4"
            >
              <div className="flex items-center gap-4 min-w-0">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-surface-2">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                  ) : (
                    <Cpu className="h-6 w-6 text-muted" />
                  )}
                </div>
                <div className="min-w-0">
                  <Link
                    href={`/products/${item.slug}`}
                    className="font-heading font-semibold hover:text-primary truncate block"
                  >
                    {item.name}
                  </Link>
                  <p className="text-xs text-muted font-mono">{item.sku}</p>
                  <p className="mt-1 text-sm font-medium">{formatINR(item.pricePaise)}</p>
                </div>
              </div>

              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 rounded-xl border border-border bg-bg p-1">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-surface-2"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-6 text-center font-mono text-sm">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg hover:bg-surface-2"
                    aria-label="Increase quantity"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
                <span className="w-24 text-right font-mono font-semibold">
                  {formatINR(item.pricePaise * item.quantity)}
                </span>
                <button
                  type="button"
                  onClick={() => removeItem(item.productId)}
                  className="text-muted hover:text-danger"
                  aria-label="Remove item"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleApplyCoupon} className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" />
                <Input
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value)}
                  placeholder="Coupon (e.g. MAKER10)"
                  className="pl-9 uppercase"
                />
              </div>
              <Button type="submit" variant="outline" disabled={checkingCoupon}>
                Apply
              </Button>
            </form>

            <div className="space-y-2 text-sm border-t border-border pt-4">
              <div className="flex justify-between">
                <span className="text-muted">Subtotal</span>
                <span className="font-mono">{formatINR(subtotalPaise)}</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-success">
                  <span>Discount ({appliedCoupon.code})</span>
                  <span className="font-mono">-{formatINR(discountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-muted">
                <span>Included GST</span>
                <span className="font-mono">{formatINR(includedGstPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Shipping</span>
                <span className="font-mono">
                  {shippingPaise === 0 ? "FREE" : formatINR(shippingPaise)}
                </span>
              </div>
              {shippingPaise > 0 && (
                <p className="text-xs text-muted">
                  Add {formatINR(149900 - taxableAfterDiscount)} more for free shipping.
                </p>
              )}
              <div className="flex justify-between border-t border-border pt-3 font-heading text-lg font-bold">
                <span>Total</span>
                <span>{formatINR(totalPaise)}</span>
              </div>
            </div>

            <Link
              href={
                appliedCoupon
                  ? `/checkout?coupon=${encodeURIComponent(appliedCoupon.code)}`
                  : "/checkout"
              }
              className="block"
            >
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
