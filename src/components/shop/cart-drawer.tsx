"use client";

import Link from "next/link";
import { X, Trash2, Plus, Minus, ShoppingBag, Cpu, ArrowRight } from "lucide-react";
import { useCartStore } from "@/stores/cart-store";
import { formatINR } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";

export function CartDrawer() {
  const { items, drawerOpen, setDrawerOpen, updateQuantity, removeItem } = useCartStore();

  if (!drawerOpen) return null;

  const subtotalPaise = items.reduce((sum, i) => sum + i.pricePaise * i.quantity, 0);

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-xs"
        onClick={() => setDrawerOpen(false)}
      />
      <aside className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-border bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-primary" />
            <h2 className="font-heading text-lg font-semibold">Your Cart ({items.length})</h2>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setDrawerOpen(false)}
            aria-label="Close cart"
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          {items.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center text-center">
              <ShoppingBag className="h-10 w-10 text-muted/50 mb-3" />
              <p className="font-medium text-text">Your cart is empty</p>
              <p className="mt-1 text-xs text-muted">
                Browse components or ask InnovativeyoU AI for a build list.
              </p>
              <Link href="/categories" onClick={() => setDrawerOpen(false)} className="mt-4">
                <Button size="sm">Browse Components</Button>
              </Link>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.productId}
                className="flex items-center gap-3 rounded-xl border border-border bg-bg p-3"
              >
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-2">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <Cpu className="h-6 w-6 text-muted" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${item.slug}`}
                    onClick={() => setDrawerOpen(false)}
                    className="block truncate text-sm font-medium hover:text-primary"
                  >
                    {item.name}
                  </Link>
                  <p className="text-xs text-muted">{formatINR(item.pricePaise)} each</p>
                  <div className="mt-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface hover:bg-surface-2"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center font-mono text-xs">{item.quantity}</span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-surface hover:bg-surface-2"
                      aria-label="Increase quantity"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col items-end gap-2">
                  <span className="font-mono text-sm font-semibold">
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
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-border bg-bg p-5 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Subtotal (incl. GST)</span>
              <span className="font-heading text-lg font-bold">{formatINR(subtotalPaise)}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Link href="/compatibility?from=cart" onClick={() => setDrawerOpen(false)}>
                <Button variant="outline" className="w-full" size="sm">
                  <Cpu className="h-3.5 w-3.5" />
                  Check Compat
                </Button>
              </Link>
              <Link href="/cart" onClick={() => setDrawerOpen(false)}>
                <Button variant="secondary" className="w-full" size="sm">
                  View Cart
                </Button>
              </Link>
            </div>
            <Link href="/checkout" onClick={() => setDrawerOpen(false)} className="block">
              <Button className="w-full">
                Proceed to Checkout
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </div>
        )}
      </aside>
    </div>
  );
}
