"use client";

import { useState } from "react";
import Link from "next/link";
import {
  X,
  Trash2,
  Plus,
  Minus,
  ShoppingBag,
  Cpu,
  ArrowRight,
  Layers,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
  Undo2,
} from "lucide-react";
import { useCartStore, type CartItem } from "@/stores/cart-store";
import {
  computeCartPricing,
  getCartLineKey,
  getLineEffectiveUnitPaise,
} from "@/lib/cart/kit-groups";
import { formatINR } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

function CartLineRow({
  item,
  discountApplies,
  onClose,
  onUpdateQty,
  onRemove,
}: {
  item: CartItem;
  discountApplies: boolean;
  onClose: () => void;
  onUpdateQty: (key: string, q: number) => void;
  onRemove: (key: string) => void;
}) {
  const key = getCartLineKey(item);
  const unitPaise = getLineEffectiveUnitPaise(item, discountApplies);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-bg p-3">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-surface-2">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
        ) : (
          <Cpu className="h-5 w-5 text-muted" />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <Link
          href={`/products/${item.slug}`}
          onClick={onClose}
          className="block truncate text-sm font-medium hover:text-primary"
        >
          {item.name}
        </Link>
        <div className="flex items-center gap-1.5 text-xs text-muted">
          <span>{formatINR(unitPaise)} each</span>
          {discountApplies && unitPaise < item.pricePaise && (
            <span className="line-through text-[11px]">{formatINR(item.pricePaise)}</span>
          )}
        </div>
        <div className="mt-1.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateQty(key, item.quantity - 1)}
            className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-surface hover:bg-surface-2"
            aria-label="Decrease quantity"
          >
            <Minus className="h-3 w-3" />
          </button>
          <span className="w-5 text-center font-mono text-xs">{item.quantity}</span>
          <button
            type="button"
            onClick={() => onUpdateQty(key, item.quantity + 1)}
            className="flex h-6 w-6 items-center justify-center rounded-md border border-border bg-surface hover:bg-surface-2"
            aria-label="Increase quantity"
          >
            <Plus className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="flex flex-col items-end gap-2">
        <span className="font-mono text-sm font-semibold">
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

export function CartDrawer() {
  const {
    items,
    lastRemovedItem,
    drawerOpen,
    setDrawerOpen,
    updateQuantity,
    removeItem,
    undoLastRemove,
    clearLastRemoved,
  } = useCartStore();
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});

  if (!drawerOpen) return null;

  const pricing = computeCartPricing(items);
  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);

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
            <h2 className="font-heading text-lg font-semibold">Your Cart ({totalCount})</h2>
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

        {lastRemovedItem && lastRemovedItem.kitId && lastRemovedItem.kitIsRequired && (
          <div className="mx-5 mt-3 flex items-center justify-between gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs">
            <div className="flex items-center gap-2 text-warning">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Removed required kit part ({lastRemovedItem.name}). Kit may not work without it.</span>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={undoLastRemove}
                className="inline-flex items-center gap-1 rounded-lg bg-warning px-2 py-1 font-semibold text-black hover:brightness-110"
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={clearLastRemoved}
                aria-label="Dismiss warning"
                className="p-1 text-muted hover:text-text"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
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
            <>
              {pricing.kitGroups.map((group) => {
                const collapsed = Boolean(collapsedGroups[group.kitGroupId]);
                return (
                  <div
                    key={group.kitGroupId}
                    className="rounded-2xl border border-primary/30 bg-primary/5 p-3 space-y-2.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [group.kitGroupId]: !collapsed,
                        }))
                      }
                      className="flex w-full items-center justify-between gap-2 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Layers className="h-4 w-4 text-primary shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-semibold text-text">
                              {group.kitName}
                            </span>
                            <Badge variant="primary" className="text-[10px] px-1.5 py-0">
                              Bundle
                            </Badge>
                          </div>
                          <p className="text-[11px] text-muted">
                            {group.items.length} parts &bull; {formatINR(group.discountedSubtotalPaise)}
                            {group.discountApplied && group.savingsPaise > 0 && (
                              <span className="ml-1.5 text-success">
                                (Saved {formatINR(group.savingsPaise)})
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      {collapsed ? (
                        <ChevronDown className="h-4 w-4 text-muted shrink-0" />
                      ) : (
                        <ChevronUp className="h-4 w-4 text-muted shrink-0" />
                      )}
                    </button>

                    {group.discountInvalidReason && (
                      <div className="rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-[11px] text-warning flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>{group.discountInvalidReason}</span>
                      </div>
                    )}

                    {!collapsed && (
                      <div className="space-y-2">
                        {group.items.map((item) => (
                          <CartLineRow
                            key={getCartLineKey(item)}
                            item={item}
                            discountApplies={group.discountApplied}
                            onClose={() => setDrawerOpen(false)}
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
                <CartLineRow
                  key={getCartLineKey(item)}
                  item={item}
                  discountApplies={false}
                  onClose={() => setDrawerOpen(false)}
                  onUpdateQty={updateQuantity}
                  onRemove={removeItem}
                />
              ))}
            </>
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-border bg-bg p-5 space-y-3">
            {pricing.kitSavingsPaise > 0 && (
              <div className="flex items-center justify-between text-xs text-success">
                <span>Kit Bundle Savings</span>
                <span>−{formatINR(pricing.kitSavingsPaise)}</span>
              </div>
            )}
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted">Subtotal (incl. GST)</span>
              <span className="font-heading text-lg font-bold">{formatINR(pricing.subtotalPaise)}</span>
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
