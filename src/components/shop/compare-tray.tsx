"use client";

import Link from "next/link";
import { X, GitCompare, Sparkles } from "lucide-react";
import { useCompareStore } from "@/stores/compare-store";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { Button } from "@/components/ui/button";

export function CompareTray() {
  const isShopLive = useIsShopLive();
  const { items, modalOpen, setModalOpen, removeItem, clear } = useCompareStore();

  if (items.length === 0) return null;

  const aiPrompt = `Compare these components for my project and tell me which fits best: ${items
    .map((i) => i.name)
    .join(" vs ")}`;

  return (
    <>
      {/* Floating Tray */}
      <div className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 flex items-center gap-3 rounded-2xl border border-primary/40 bg-surface/95 px-4 py-2.5 shadow-2xl backdrop-blur-md">
        <GitCompare className="h-4 w-4 text-primary shrink-0" />
        <span className="text-xs font-medium text-text">
          Compare ({items.length}/4)
        </span>
        <div className="hidden sm:flex items-center gap-1.5">
          {items.map((p) => (
            <span
              key={p.id}
              className="inline-flex items-center gap-1 rounded-full border border-border bg-bg px-2.5 py-0.5 text-[11px]"
            >
              <span className="max-w-[100px] truncate">{p.name}</span>
              <button
                type="button"
                onClick={() => removeItem(p.id)}
                aria-label={`Remove ${p.name} from compare`}
                className="text-muted hover:text-danger"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
        <Button
          size="sm"
          disabled={items.length < 2}
          onClick={() => setModalOpen(true)}
        >
          Compare Now
        </Button>
        <button
          type="button"
          onClick={clear}
          className="text-xs text-muted hover:text-text"
        >
          Clear
        </button>
      </div>

      {/* Comparison Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Product comparison"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setModalOpen(false)}
          />
          <div className="relative z-10 w-full max-w-5xl max-h-[85vh] overflow-auto rounded-2xl border border-border bg-surface p-6 shadow-2xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-heading text-xl font-bold">
                Side-by-Side Comparison ({items.length} products)
              </h2>
              <div className="flex items-center gap-2">
                <Link
                  href={`/assistant?q=${encodeURIComponent(aiPrompt)}`}
                  onClick={() => setModalOpen(false)}
                >
                  <Button size="sm" variant="ai">
                    <Sparkles className="h-3.5 w-3.5" />
                    Ask AI which fits my project
                  </Button>
                </Link>
                <Button
                  size="icon"
                  variant="ghost"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close comparison"
                >
                  <X className="h-5 w-5" />
                </Button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-border">
                    <th className="py-2.5 pr-4 text-muted font-medium">Spec</th>
                    {items.map((p) => (
                      <th key={p.id} className="py-2.5 px-3 font-heading text-sm font-semibold">
                        <Link
                          href={`/products/${p.slug}`}
                          onClick={() => setModalOpen(false)}
                          className="hover:text-primary"
                        >
                          {p.name}
                        </Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  <tr>
                    <td className="py-2.5 pr-4 text-muted">Price</td>
                    {items.map((p) => (
                      <td key={p.id} className="py-2.5 px-3 font-mono font-bold text-primary">
                        {isShopLive ? formatINR(p.price_paise) : "Coming soon"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-muted">Brand</td>
                    {items.map((p) => (
                      <td key={p.id} className="py-2.5 px-3">{p.brand}</td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-muted">Stock</td>
                    {items.map((p) => (
                      <td key={p.id} className="py-2.5 px-3">
                        {!isShopLive ? (
                          <span className="text-warning">Coming soon</span>
                        ) : p.stock_qty > 0 ? (
                          <span className="text-success">In Stock ({p.stock_qty})</span>
                        ) : (
                          <span className="text-danger">Out of Stock</span>
                        )}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-muted">Operating Voltage</td>
                    {items.map((p) => {
                      const e = p.product_electrical;
                      return (
                        <td key={p.id} className="py-2.5 px-3 font-mono">
                          {e?.operating_voltage_min != null && e?.operating_voltage_max != null
                            ? `${e.operating_voltage_min}V – ${e.operating_voltage_max}V`
                            : "—"}
                        </td>
                      );
                    })}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-muted">Logic Level</td>
                    {items.map((p) => (
                      <td key={p.id} className="py-2.5 px-3 font-mono">
                        {p.product_electrical?.logic_level_v != null
                          ? `${p.product_electrical.logic_level_v}V`
                          : "—"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-muted">Interfaces</td>
                    {items.map((p) => (
                      <td key={p.id} className="py-2.5 px-3 font-mono">
                        {p.product_electrical?.interfaces?.join(", ") || "—"}
                      </td>
                    ))}
                  </tr>
                  <tr>
                    <td className="py-2.5 pr-4 text-muted">Verification</td>
                    {items.map((p) => (
                      <td key={p.id} className="py-2.5 px-3 capitalize">
                        {p.product_electrical?.verification_status ?? "unverified"}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
