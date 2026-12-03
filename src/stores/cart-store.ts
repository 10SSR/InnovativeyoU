"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { getCartLineKey } from "@/lib/cart/kit-groups";

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  sku: string;
  pricePaise: number;
  mrpPaise: number;
  gstRate: number;
  imageUrl: string | null;
  stockQty: number;
  quantity: number;
  // Kit bundle metadata (optional)
  kitId?: string;
  kitGroupId?: string;
  kitName?: string;
  kitImageUrl?: string | null;
  kitDiscountPercent?: number;
  kitIsRequired?: boolean;
  kitRequiredProductIds?: string[];
  kitSwappable?: boolean;
  kitSwapGroup?: string | null;
}

export interface AddKitPayload {
  kitId: string;
  kitName: string;
  kitImageUrl?: string | null;
  discountPercent: number;
  requiredProductIds: string[];
  items: (Omit<CartItem, "quantity" | "kitId" | "kitGroupId" | "kitName" | "kitImageUrl" | "kitDiscountPercent" | "kitRequiredProductIds"> & {
    quantity: number;
  })[];
}

interface CartState {
  items: CartItem[];
  lastRemovedItem: CartItem | null;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (
    item: Omit<CartItem, "quantity">,
    qty?: number
  ) => void;
  addKit: (payload: AddKitPayload) => string;
  updateQuantity: (lineKey: string, quantity: number) => void;
  removeItem: (lineKey: string) => void;
  undoLastRemove: () => void;
  clearLastRemoved: () => void;
  clearCart: () => void;
  setItems: (items: CartItem[]) => void;
}

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      items: [],
      lastRemovedItem: null,
      drawerOpen: false,
      setDrawerOpen: (open) => set({ drawerOpen: open }),

      addItem: (item, qty = 1) =>
        set((state) => {
          const targetKey = getCartLineKey(item);
          const existing = state.items.find((i) => getCartLineKey(i) === targetKey);
          if (existing) {
            const nextQty = Math.min(existing.quantity + qty, Math.max(1, item.stockQty));
            return {
              items: state.items.map((i) =>
                getCartLineKey(i) === targetKey ? { ...i, quantity: nextQty } : i
              ),
            };
          }
          return {
            items: [
              ...state.items,
              { ...item, quantity: Math.min(qty, Math.max(1, item.stockQty)) },
            ],
          };
        }),

      addKit: (payload) => {
        let assignedGroupId = "";
        set((state) => {
          // Check if an existing group for this kitId has the same product IDs -> increment quantities
          const existingGroupItem = state.items.find((i) => i.kitId === payload.kitId && i.kitGroupId);
          if (existingGroupItem?.kitGroupId) {
            const groupId = existingGroupItem.kitGroupId;
            const groupItems = state.items.filter((i) => i.kitGroupId === groupId);
            const groupProdIds = new Set(groupItems.map((i) => i.productId));
            const payloadProdIds = new Set(payload.items.map((i) => i.productId));
            const sameComposition =
              groupProdIds.size === payloadProdIds.size &&
              Array.from(payloadProdIds).every((id) => groupProdIds.has(id));

            if (sameComposition) {
              assignedGroupId = groupId;
              const qtyByProd = new Map(payload.items.map((i) => [i.productId, i.quantity]));
              return {
                items: state.items.map((i) => {
                  if (i.kitGroupId !== groupId) return i;
                  const addQ = qtyByProd.get(i.productId) ?? 1;
                  return {
                    ...i,
                    quantity: Math.min(i.quantity + addQ, Math.max(1, i.stockQty)),
                  };
                }),
              };
            }
          }

          assignedGroupId = `kit-${payload.kitId}-${Date.now().toString(36)}`;
          const newLines: CartItem[] = payload.items.map((i) => ({
            ...i,
            quantity: Math.min(i.quantity, Math.max(1, i.stockQty)),
            kitId: payload.kitId,
            kitGroupId: assignedGroupId,
            kitName: payload.kitName,
            kitImageUrl: payload.kitImageUrl ?? null,
            kitDiscountPercent: payload.discountPercent,
            kitRequiredProductIds: payload.requiredProductIds,
          }));

          return {
            items: [...state.items, ...newLines],
          };
        });
        return assignedGroupId;
      },

      updateQuantity: (lineKey, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            const removed = state.items.find((i) => getCartLineKey(i) === lineKey) ?? null;
            return {
              items: state.items.filter((i) => getCartLineKey(i) !== lineKey),
              lastRemovedItem: removed,
            };
          }
          return {
            items: state.items.map((i) =>
              getCartLineKey(i) === lineKey
                ? { ...i, quantity: Math.min(quantity, Math.max(1, i.stockQty)) }
                : i
            ),
          };
        }),

      removeItem: (lineKey) =>
        set((state) => {
          const removed = state.items.find((i) => getCartLineKey(i) === lineKey) ?? null;
          return {
            items: state.items.filter((i) => getCartLineKey(i) !== lineKey),
            lastRemovedItem: removed,
          };
        }),

      undoLastRemove: () =>
        set((state) => {
          if (!state.lastRemovedItem) return state;
          const key = getCartLineKey(state.lastRemovedItem);
          const exists = state.items.some((i) => getCartLineKey(i) === key);
          return {
            items: exists ? state.items : [...state.items, state.lastRemovedItem],
            lastRemovedItem: null,
          };
        }),

      clearLastRemoved: () => set({ lastRemovedItem: null }),
      clearCart: () => set({ items: [], lastRemovedItem: null }),
      setItems: (items) => set({ items }),
    }),
    {
      name: "iyou-cart",
      partialize: (state) => ({ items: state.items }),
    }
  )
);
