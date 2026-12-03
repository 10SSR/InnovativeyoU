"use client";

import { create } from "zustand";
import type { Product } from "@/types/domain";

interface CompareState {
  items: Product[];
  modalOpen: boolean;
  setModalOpen: (open: boolean) => void;
  toggleItem: (product: Product) => void;
  removeItem: (productId: string) => void;
  clear: () => void;
}

export const useCompareStore = create<CompareState>((set) => ({
  items: [],
  modalOpen: false,
  setModalOpen: (open) => set({ modalOpen: open }),
  toggleItem: (product) =>
    set((state) => {
      const exists = state.items.some((p) => p.id === product.id);
      if (exists) {
        return { items: state.items.filter((p) => p.id !== product.id) };
      }
      if (state.items.length >= 4) {
        return state; // max 4 items
      }
      return { items: [...state.items, product] };
    }),
  removeItem: (productId) =>
    set((state) => ({
      items: state.items.filter((p) => p.id !== productId),
    })),
  clear: () => set({ items: [], modalOpen: false }),
}));
