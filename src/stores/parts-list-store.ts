"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface PartsListItem {
  productId: string;
  slug: string;
  name: string;
  sku?: string;
  category?: string | null;
  imageUrl?: string | null;
  specSummary?: string | null;
  quantity: number;
  notes: string;
  /** Optional price typed by the user themselves (in INR). Never seeded from catalogue. */
  userPriceInr: number | null;
  addedAt: string;
}

export type AddPartsListInput = Omit<PartsListItem, "quantity" | "notes" | "userPriceInr" | "addedAt"> & {
  quantity?: number;
  notes?: string;
  userPriceInr?: number | null;
};

interface PartsListState {
  items: PartsListItem[];
  synced: boolean;
  addItem: (item: AddPartsListInput) => void;
  addItems: (items: AddPartsListInput[]) => void;
  removeItem: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  updateNotes: (productId: string, notes: string) => void;
  updateUserPrice: (productId: string, priceInr: number | null) => void;
  clear: () => void;
  setItems: (items: PartsListItem[]) => void;
  mergeItems: (remoteItems: PartsListItem[]) => PartsListItem[];
  getTotalCount: () => number;
  getUserEnteredTotal: () => { total: number; pricedCount: number; totalCount: number };
}

function normalizePrice(val: number | null | undefined): number | null {
  if (val === null || val === undefined || !Number.isFinite(val) || val < 0) return null;
  return Math.round(val * 100) / 100;
}

export function buildPartsListCsv(items: PartsListItem[]): string {
  const escape = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const header = ["Name", "SKU", "Category", "Spec to look for", "Quantity", "My Price (INR)", "My Line Total (INR)", "Notes"];
  const rows = items.map((item) => {
    const lineTotal = item.userPriceInr !== null ? (item.userPriceInr * item.quantity).toFixed(2) : "";
    return [
      escape(item.name),
      escape(item.sku ?? ""),
      escape(item.category ?? ""),
      escape(item.specSummary ?? ""),
      String(item.quantity),
      item.userPriceInr !== null ? item.userPriceInr.toFixed(2) : "",
      lineTotal,
      escape(item.notes ?? ""),
    ].join(",");
  });
  return [header.join(","), ...rows].join("\n");
}

export function buildPartsListText(items: PartsListItem[]): string {
  const lines = items.map((item, idx) => {
    const spec = item.specSummary ? ` — Spec: ${item.specSummary}` : "";
    const price = item.userPriceInr !== null ? ` — My est.: ${item.userPriceInr}/ea` : "";
    const note = item.notes ? ` (${item.notes})` : "";
    return `${idx + 1}. ${item.name} × ${item.quantity}${spec}${price}${note}`;
  });
  const total = items.reduce(
    (sum, item) => sum + (item.userPriceInr !== null ? item.userPriceInr * item.quantity : 0),
    0
  );
  const pricedCount = items.filter((i) => i.userPriceInr !== null).length;
  if (pricedCount > 0) {
    lines.push(`\nPersonal estimate (${pricedCount}/${items.length} parts priced by me): ${total.toFixed(2)} INR`);
  }
  return lines.join("\n");
}

export function encodeSharePayload(items: PartsListItem[]): string {
  const minimal = items.map((i) => ({
    id: i.productId,
    s: i.slug,
    n: i.name,
    c: i.category ?? undefined,
    sp: i.specSummary ?? undefined,
    q: i.quantity,
    nt: i.notes || undefined,
    p: i.userPriceInr ?? undefined,
  }));
  const json = JSON.stringify(minimal);
  if (typeof btoa === "function") {
    return btoa(unescape(encodeURIComponent(json))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  return Buffer.from(json, "utf8").toString("base64url");
}

export function decodeSharePayload(encoded: string): PartsListItem[] {
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const json =
      typeof atob === "function"
        ? decodeURIComponent(escape(atob(base64)))
        : Buffer.from(encoded, "base64url").toString("utf8");
    const parsed = JSON.parse(json) as Array<{
      id?: string;
      s?: string;
      n?: string;
      c?: string;
      sp?: string;
      q?: number;
      nt?: string;
      p?: number;
    }>;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x) => x && typeof x.n === "string" && x.n.trim().length > 0)
      .map((x, idx) => ({
        productId: typeof x.id === "string" ? x.id : `shared-${idx}`,
        slug: typeof x.s === "string" ? x.s : "",
        name: x.n!.trim(),
        category: x.c ?? null,
        specSummary: x.sp ?? null,
        imageUrl: null,
        quantity: typeof x.q === "number" && x.q >= 1 ? Math.round(x.q) : 1,
        notes: typeof x.nt === "string" ? x.nt : "",
        userPriceInr: typeof x.p === "number" && x.p >= 0 ? x.p : null,
        addedAt: new Date().toISOString(),
      }));
  } catch {
    return [];
  }
}

export const usePartsListStore = create<PartsListState>()(
  persist(
    (set, get) => ({
      items: [],
      synced: false,

      addItem: (input) => {
        const qty = Math.max(1, Math.min(999, Math.round(input.quantity ?? 1)));
        const now = new Date().toISOString();
        set((state) => {
          const existing = state.items.find((i) => i.productId === input.productId);
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.productId === input.productId
                  ? {
                      ...i,
                      quantity: Math.min(999, i.quantity + qty),
                      specSummary: i.specSummary || input.specSummary || null,
                      imageUrl: i.imageUrl || input.imageUrl || null,
                    }
                  : i
              ),
            };
          }
          return {
            items: [
              ...state.items,
              {
                productId: input.productId,
                slug: input.slug,
                name: input.name,
                sku: input.sku,
                category: input.category ?? null,
                imageUrl: input.imageUrl ?? null,
                specSummary: input.specSummary ?? null,
                quantity: qty,
                notes: input.notes ?? "",
                userPriceInr: normalizePrice(input.userPriceInr),
                addedAt: now,
              },
            ],
          };
        });
      },

      addItems: (inputs) => {
        for (const item of inputs) {
          get().addItem(item);
        }
      },

      removeItem: (productId) => {
        set((state) => ({
          items: state.items.filter((i) => i.productId !== productId),
        }));
      },

      updateQuantity: (productId, quantity) => {
        const safe = Math.max(1, Math.min(999, Math.round(quantity || 1)));
        set((state) => ({
          items: state.items.map((i) =>
            i.productId === productId ? { ...i, quantity: safe } : i
          ),
        }));
      },

      updateNotes: (productId, notes) => {
        set((state) => ({
          items: state.items.map((i) =>
            i.productId === productId ? { ...i, notes: notes.slice(0, 500) } : i
          ),
        }));
      },

      updateUserPrice: (productId, priceInr) => {
        set((state) => ({
          items: state.items.map((i) =>
            i.productId === productId ? { ...i, userPriceInr: normalizePrice(priceInr) } : i
          ),
        }));
      },

      clear: () => set({ items: [] }),

      setItems: (items) => set({ items, synced: true }),

      mergeItems: (remoteItems) => {
        const local = get().items;
        const map = new Map<string, PartsListItem>();
        for (const r of remoteItems) {
          map.set(r.productId, { ...r });
        }
        for (const l of local) {
          const existing = map.get(l.productId);
          if (existing) {
            map.set(l.productId, {
              ...existing,
              quantity: Math.max(existing.quantity, l.quantity),
              notes: l.notes || existing.notes,
              userPriceInr: l.userPriceInr ?? existing.userPriceInr,
            });
          } else {
            map.set(l.productId, { ...l });
          }
        }
        const merged = Array.from(map.values());
        set({ items: merged, synced: true });
        return merged;
      },

      getTotalCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),

      getUserEnteredTotal: () => {
        const items = get().items;
        let total = 0;
        let pricedCount = 0;
        for (const item of items) {
          if (item.userPriceInr !== null && Number.isFinite(item.userPriceInr)) {
            total += item.userPriceInr * item.quantity;
            pricedCount += 1;
          }
        }
        return { total: Math.round(total * 100) / 100, pricedCount, totalCount: items.length };
      },
    }),
    {
      name: "iyu-parts-list-v1",
      partialize: (state) => ({ items: state.items }),
    }
  )
);
