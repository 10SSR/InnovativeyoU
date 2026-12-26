"use client";

import { ShoppingCart, ListPlus } from "lucide-react";
import { CONNECTION_TYPE_META, type DesignSpec } from "@/lib/studio/spec-schema";
import type { CatalogueMatch } from "@/lib/studio/parts/types";
import { getPartDefinition } from "@/lib/studio/parts";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { usePartsListStore } from "@/stores/parts-list-store";
import { toast } from "@/components/ui/toast";

export interface AggregatedPartRow {
  index: number;
  partIds: string[];
  libraryKey: string;
  label: string;
  qty: number;
  sizeMm: [number, number, number];
  isGeneric: boolean;
  sku: string | null;
  catalogue: CatalogueMatch | null;
}

export function aggregateSpecParts(
  spec: DesignSpec,
  catalogueByKey: Record<string, CatalogueMatch | null> = {}
): AggregatedPartRow[] {
  const rows: AggregatedPartRow[] = [];
  const byKey = new Map<string, AggregatedPartRow>();

  for (const part of spec.parts) {
    const def = getPartDefinition(part.libraryKey);
    const sizeKey = part.size.map((v) => Math.round(v)).join("x");
    const groupKey = `${part.libraryKey}|${sizeKey}|${part.label}`;
    const existing = byKey.get(groupKey);
    if (existing) {
      existing.qty += 1;
      existing.partIds.push(part.id);
      continue;
    }

    const cat = catalogueByKey[part.libraryKey] ?? null;
    const isGeneric = Boolean(part.generic || def?.isGeneric || !def);
    const row: AggregatedPartRow = {
      index: rows.length + 1,
      partIds: [part.id],
      libraryKey: part.libraryKey,
      label: part.label,
      qty: 1,
      sizeMm: part.size,
      isGeneric,
      sku: cat?.sku ?? part.sku ?? null,
      catalogue: cat,
    };
    byKey.set(groupKey, row);
    rows.push(row);
  }

  return rows;
}

interface PartsTableProps {
  spec: DesignSpec;
  catalogueByKey?: Record<string, CatalogueMatch | null>;
  selectedPartId?: string | null;
  onSelectPart?: (partId: string) => void;
  onAddToCart?: (match: CatalogueMatch, qty: number) => void;
  onAddAllToCart?: () => void;
  compact?: boolean;
}

export function StudioPartsTable({
  spec,
  catalogueByKey = {},
  selectedPartId = null,
  onSelectPart,
  onAddToCart,
  onAddAllToCart,
  compact = false,
}: PartsTableProps) {
  const isShopLive = useIsShopLive();
  const addPartsItem = usePartsListStore((s) => s.addItem);
  const rows = aggregateSpecParts(spec, catalogueByKey);
  const availableRows = rows.filter((r) => r.catalogue && r.catalogue.stockQty > 0);

  const handleAddRowToPartsList = (row: AggregatedPartRow) => {
    addPartsItem({
      productId: row.catalogue?.productId ?? row.sku ?? row.libraryKey,
      slug: row.catalogue?.slug ?? "",
      name: row.label,
      sku: row.sku ?? undefined,
      imageUrl: row.catalogue?.imageUrl ?? null,
      specSummary: `≈ ${Math.round(row.sizeMm[0])}×${Math.round(row.sizeMm[1])}×${Math.round(row.sizeMm[2])} mm`,
      quantity: row.qty,
    });
    toast(`Added ${row.label} to your parts list`, { type: "success" });
  };

  const handleAddAllToPartsList = () => {
    for (const row of rows) {
      addPartsItem({
        productId: row.catalogue?.productId ?? row.sku ?? row.libraryKey,
        slug: row.catalogue?.slug ?? "",
        name: row.label,
        sku: row.sku ?? undefined,
        imageUrl: row.catalogue?.imageUrl ?? null,
        specSummary: `≈ ${Math.round(row.sizeMm[0])}×${Math.round(row.sizeMm[1])}×${Math.round(row.sizeMm[2])} mm`,
        quantity: row.qty,
      });
    }
    toast(`Added ${rows.length} part(s) to your parts list`, { type: "success" });
  };

  return (
    <div
      className="flex flex-col rounded-2xl border border-border bg-surface text-foreground"
      data-testid="studio-parts-table"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold">Parts list ({spec.parts.length})</h3>
          <p className="text-xs text-muted">
            {isShopLive
              ? "Approximate sizes · Live store availability"
              : "Approximate sizes · Shop coming soon"}
          </p>
        </div>
        {isShopLive ? (
          onAddAllToCart && availableRows.length > 0 && (
            <button
              type="button"
              data-testid="studio-parts-add-all-cart"
              onClick={onAddAllToCart}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg hover:opacity-90 transition-opacity"
            >
              <ShoppingCart className="h-3.5 w-3.5" />
              Add all ({availableRows.length})
            </button>
          )
        ) : (
          rows.length > 0 && (
            <button
              type="button"
              data-testid="studio-parts-add-all-list"
              onClick={handleAddAllToPartsList}
              className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg hover:opacity-90 transition-opacity"
            >
              <ListPlus className="h-3.5 w-3.5" />
              Add all to my parts list ({rows.length})
            </button>
          )
        )}
      </div>

      <div className={compact ? "max-h-[420px] overflow-auto" : "overflow-x-auto"}>
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 border-b border-border bg-surface/95 text-muted">
            <tr>
              <th className="px-3 py-2 font-medium">No.</th>
              <th className="px-3 py-2 font-medium">Part</th>
              <th className="px-3 py-2 font-medium text-right">Qty</th>
              <th className="px-3 py-2 font-medium whitespace-nowrap">Size (≈ mm)</th>
              <th className="px-3 py-2 font-medium">SKU / Store</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const isSelected = selectedPartId ? row.partIds.includes(selectedPartId) : false;
              return (
                <tr
                  key={`${row.index}-${row.libraryKey}`}
                  data-testid={`studio-parts-row-${row.index}`}
                  onClick={() => onSelectPart?.(row.partIds[0]!)}
                  className={`transition-colors ${onSelectPart ? "cursor-pointer hover:bg-muted/10" : ""} ${
                    isSelected ? "bg-primary/10" : ""
                  }`}
                >
                  <td className="px-3 py-2.5 font-mono text-muted">{row.index}</td>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-foreground">{row.label}</div>
                    <div className="text-[11px] text-muted">
                      {row.isGeneric ? "generic shape" : row.libraryKey}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono">{row.qty}</td>
                  <td className="px-3 py-2.5 font-mono whitespace-nowrap text-muted">
                    ≈ {Math.round(row.sizeMm[0])}×{Math.round(row.sizeMm[1])}×{Math.round(row.sizeMm[2])}
                  </td>
                  <td className="px-3 py-2.5">
                    {isShopLive && row.catalogue ? (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[11px]">{row.catalogue.sku}</span>
                          <span className="font-medium text-foreground">
                            {formatINR(row.catalogue.pricePaise)}
                          </span>
                        </div>
                        {onAddToCart && (
                          <button
                            type="button"
                            data-testid={`studio-parts-add-cart-${row.index}`}
                            disabled={row.catalogue.stockQty <= 0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onAddToCart(row.catalogue!, row.qty);
                            }}
                            className="w-fit rounded-full border border-border px-2 py-0.5 text-[11px] font-medium hover:bg-primary/10 disabled:opacity-50"
                          >
                            {row.catalogue.stockQty > 0 ? "Add to cart" : "Out of stock"}
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col gap-1">
                        <span className="text-[11px] text-amber-600 dark:text-amber-400">
                          {row.isGeneric ? "generic" : "Coming soon"}
                        </span>
                        <button
                          type="button"
                          data-testid={`studio-parts-add-list-${row.index}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAddRowToPartsList(row);
                          }}
                          className="w-fit rounded-full border border-border px-2 py-0.5 text-[11px] font-medium hover:bg-primary/10"
                        >
                          Add to my parts list
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {spec.connections.length > 0 && (
        <div
          className="border-t border-border px-4 py-3 text-xs"
          data-testid="studio-connections-list"
        >
          <div className="mb-1.5 font-semibold text-muted">
            Connections ({spec.connections.length})
          </div>
          <ul className="space-y-1">
            {spec.connections.map((conn, idx) => {
              const fromLabel =
                spec.parts.find((p) => p.id === conn.from)?.label ?? conn.from;
              const toLabel =
                spec.parts.find((p) => p.id === conn.to)?.label ?? conn.to;
              const meta = CONNECTION_TYPE_META[conn.type] ?? CONNECTION_TYPE_META.other;
              return (
                <li
                  key={`${conn.from}-${conn.to}-${conn.type}-${idx}`}
                  className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px]"
                >
                  <span
                    className="inline-flex items-center gap-1 rounded-full border border-border px-1.5 py-0.5 font-medium text-foreground"
                    title={meta.label}
                  >
                    <span aria-hidden="true">{meta.symbol}</span>
                    {meta.label}
                  </span>
                  <span className="text-foreground">{fromLabel}</span>
                  <span className="text-muted">→</span>
                  <span className="text-foreground">{toLabel}</span>
                  {conn.note && (
                    <span className="text-muted">({conn.note})</span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
