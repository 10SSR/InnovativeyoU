"use client";

import { useMemo, useState } from "react";
import {
  Eye,
  FileDown,
  Plus,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import type {
  Category,
  PriceHistoryEntry,
  Product,
  ProductAdminOnlyCost,
} from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

export function AdminProductsPanel({
  products,
  setProducts,
  categories,
  newProd,
  setNewProd,
  onCreateProduct,
  onQuickStockUpdate,
  onDeleteProduct,
  onExportCsv,
}: {
  products: Product[];
  setProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  categories: Category[];
  newProd: {
    sku: string;
    name: string;
    brand: string;
    short_description: string;
    description: string;
    category_id: string;
    price_rupees: string;
    mrp_rupees: string;
    stock_qty: string;
  };
  setNewProd: React.Dispatch<
    React.SetStateAction<{
      sku: string;
      name: string;
      brand: string;
      short_description: string;
      description: string;
      category_id: string;
      price_rupees: string;
      mrp_rupees: string;
      stock_qty: string;
    }>
  >;
  onCreateProduct: (e: React.FormEvent) => Promise<void>;
  onQuickStockUpdate: (id: string, stock_qty: number) => Promise<void>;
  onDeleteProduct: (id: string) => Promise<void>;
  onExportCsv: () => void;
}) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [publishedFilter, setPublishedFilter] = useState<"all" | "published" | "unpublished">("all");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "all" | "coming_soon" | "in_stock" | "out_of_stock"
  >("all");

  // Compliance queue confirmation checkboxes keyed by product id
  const [confirmedIds, setConfirmedIds] = useState<Record<string, boolean>>({});
  const [publishingId, setPublishingId] = useState<string | null>(null);

  // Price editing state (integer rupees)
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>({});
  const [savingPriceId, setSavingPriceId] = useState<string | null>(null);

  // Product detail modal state
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailCost, setDetailCost] = useState<ProductAdminOnlyCost | null>(null);
  const [detailHistory, setDetailHistory] = useState<PriceHistoryEntry[]>([]);

  const catNameById = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories]
  );

  const complianceQueue = useMemo(
    () => products.filter((p) => !p.is_active || p.published === false),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q && !p.sku.toLowerCase().includes(q) && !p.name.toLowerCase().includes(q)) {
        return false;
      }
      if (categoryFilter !== "all" && p.category_id !== categoryFilter) {
        return false;
      }
      const isPub = Boolean(p.is_active && p.published !== false);
      if (publishedFilter === "published" && !isPub) return false;
      if (publishedFilter === "unpublished" && isPub) return false;

      const avail =
        p.availability ?? (p.stock_qty > 0 ? "in_stock" : "out_of_stock");
      if (availabilityFilter !== "all" && avail !== availabilityFilter) return false;
      return true;
    });
  }, [products, search, categoryFilter, publishedFilter, availabilityFilter]);

  const handlePublishFromQueue = async (p: Product) => {
    if (!confirmedIds[p.id]) return;
    setPublishingId(p.id);
    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: p.id,
          is_active: true,
          published: true,
          compliance_confirmed: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Failed to publish");
      setProducts((prev) => prev.map((item) => (item.id === p.id ? data.product : item)));
      toast("Published after compliance review", { description: p.name, type: "success" });
    } catch (err) {
      toast("Could not publish product", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setPublishingId(null);
    }
  };

  const handleSavePrice = async (p: Product) => {
    const raw = priceDrafts[p.id];
    if (raw === undefined) return;
    const priceInr = Number(raw);
    if (!Number.isInteger(priceInr) || priceInr <= 0) {
      toast("Enter a positive integer rupee price", { type: "error" });
      return;
    }
    setSavingPriceId(p.id);
    try {
      const res = await fetch("/api/admin/products", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: p.id,
          price_inr: priceInr,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Price update failed");
      setProducts((prev) => prev.map((item) => (item.id === p.id ? data.product : item)));
      setPriceDrafts((prev) => {
        const next = { ...prev };
        delete next[p.id];
        return next;
      });
      toast("Price updated", {
        description: `${p.sku}: ₹${priceInr} (history recorded)`,
        type: "success",
      });
    } catch (err) {
      toast("Price update failed", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSavingPriceId(null);
    }
  };

  const openDetails = async (p: Product) => {
    setDetailProduct(p);
    setDetailLoading(true);
    setDetailCost(null);
    setDetailHistory([]);
    try {
      const res = await fetch(`/api/admin/products/${encodeURIComponent(p.id)}/details`);
      const data = await res.json();
      if (res.ok) {
        setDetailCost(data.cost ?? null);
        setDetailHistory(data.priceHistory ?? []);
      }
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Compliance Review Queue */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-warning" />
            Compliance Review Queue ({complianceQueue.length} unpublished)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {complianceQueue.length === 0 ? (
            <p className="text-xs text-muted">All products are published.</p>
          ) : (
            <div className="divide-y divide-border/60">
              {complianceQueue.map((p) => (
                <div
                  key={p.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-muted">{p.sku}</span>
                      <span className="font-medium">{p.name}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(p.compliance_review ?? []).length > 0 ? (
                        (p.compliance_review ?? []).map((reason) => (
                          <Badge key={reason} variant="warning">
                            {reason}
                          </Badge>
                        ))
                      ) : (
                        <Badge variant="default">unpublished</Badge>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={Boolean(confirmedIds[p.id])}
                        onChange={(e) =>
                          setConfirmedIds((prev) => ({
                            ...prev,
                            [p.id]: e.target.checked,
                          }))
                        }
                      />
                      <span>Review complete</span>
                    </label>
                    <Button
                      size="sm"
                      disabled={!confirmedIds[p.id] || publishingId === p.id}
                      onClick={() => handlePublishFromQueue(p)}
                    >
                      {publishingId === p.id ? "Publishing..." : "Publish"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add New Product */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Add New Product</CardTitle>
          <Button variant="outline" size="sm" onClick={onExportCsv}>
            <FileDown className="h-4 w-4" />
            Export CSV
          </Button>
        </CardHeader>
        <CardContent>
          <form onSubmit={onCreateProduct} className="grid gap-3 sm:grid-cols-3">
            <Input
              placeholder="SKU (e.g. IYOU-SEN-099)"
              required
              value={newProd.sku}
              onChange={(e) => setNewProd({ ...newProd, sku: e.target.value })}
            />
            <Input
              placeholder="Product Name"
              required
              value={newProd.name}
              onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
            />
            <select
              value={newProd.category_id}
              onChange={(e) => setNewProd({ ...newProd, category_id: e.target.value })}
              className="h-10 rounded-xl border border-border bg-bg px-3 text-sm"
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <Input
              placeholder="Short description"
              required
              value={newProd.short_description}
              onChange={(e) => setNewProd({ ...newProd, short_description: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Price (INR)"
              required
              value={newProd.price_rupees}
              onChange={(e) => setNewProd({ ...newProd, price_rupees: e.target.value })}
            />
            <Input
              type="number"
              placeholder="Stock Qty"
              required
              value={newProd.stock_qty}
              onChange={(e) => setNewProd({ ...newProd, stock_qty: e.target.value })}
            />
            <Button type="submit" size="sm" className="sm:col-span-3 w-fit">
              <Plus className="h-4 w-4" />
              Create Product
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Filters + Products Table */}
      <Card>
        <CardHeader className="space-y-3">
          <CardTitle className="text-base">
            Catalogue ({filteredProducts.length} of {products.length})
          </CardTitle>
          <div className="grid gap-2 sm:grid-cols-4">
            <Input
              placeholder="Search SKU or name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-10 rounded-xl border border-border bg-bg px-3 text-sm"
              aria-label="Filter by category"
            >
              <option value="all">All categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select
              value={publishedFilter}
              onChange={(e) =>
                setPublishedFilter(e.target.value as "all" | "published" | "unpublished")
              }
              className="h-10 rounded-xl border border-border bg-bg px-3 text-sm"
              aria-label="Filter by published status"
            >
              <option value="all">All statuses</option>
              <option value="published">Published</option>
              <option value="unpublished">Unpublished</option>
            </select>
            <select
              value={availabilityFilter}
              onChange={(e) =>
                setAvailabilityFilter(
                  e.target.value as "all" | "coming_soon" | "in_stock" | "out_of_stock"
                )
              }
              className="h-10 rounded-xl border border-border bg-bg px-3 text-sm"
              aria-label="Filter by availability"
            >
              <option value="all">All availability</option>
              <option value="coming_soon">Coming soon</option>
              <option value="in_stock">In stock</option>
              <option value="out_of_stock">Out of stock</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-muted">
                <th className="py-2">SKU</th>
                <th className="py-2">Name</th>
                <th className="py-2">Category</th>
                <th className="py-2">Status</th>
                <th className="py-2">Price (₹)</th>
                <th className="py-2">Stock</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredProducts.map((p) => {
                const isPub = Boolean(p.is_active && p.published !== false);
                const avail =
                  p.availability ?? (p.stock_qty > 0 ? "in_stock" : "out_of_stock");
                const currentRupees = Math.round(p.price_paise / 100);
                const draftVal = priceDrafts[p.id] ?? String(currentRupees);
                const dirtyPrice =
                  priceDrafts[p.id] !== undefined && Number(priceDrafts[p.id]) !== currentRupees;

                return (
                  <tr key={p.id}>
                    <td className="py-2.5 font-mono">{p.sku}</td>
                    <td className="py-2.5 font-medium">{p.name}</td>
                    <td className="py-2.5 text-muted">
                      {p.category_id ? catNameById.get(p.category_id) ?? p.category_id : "—"}
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-wrap gap-1">
                        <Badge variant={isPub ? "success" : "warning"}>
                          {isPub ? "Published" : "Unpublished"}
                        </Badge>
                        <Badge variant="default">{avail}</Badge>
                      </div>
                    </td>
                    <td className="py-2.5">
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={draftVal}
                            onChange={(e) =>
                              setPriceDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))
                            }
                            className="w-20 rounded-lg border border-border bg-bg px-2 py-1 font-mono"
                            aria-label={`Price in INR for ${p.name}`}
                          />
                          {dirtyPrice && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={savingPriceId === p.id}
                              onClick={() => handleSavePrice(p)}
                            >
                              {savingPriceId === p.id ? "..." : "Save"}
                            </Button>
                          )}
                        </div>
                        {p.priceVerified ? (
                          <span className="text-[10px] font-medium text-emerald-600 dark:text-emerald-400">
                            Verified price
                          </span>
                        ) : (
                          <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400">
                            Unverified seed price
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5">
                      <input
                        type="number"
                        defaultValue={p.stock_qty}
                        onBlur={(e) => onQuickStockUpdate(p.id, Number(e.target.value))}
                        className="w-16 rounded-lg border border-border bg-bg px-2 py-1 font-mono"
                        aria-label={`Stock for ${p.name}`}
                      />
                    </td>
                    <td className="py-2.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openDetails(p)}
                          className="text-muted hover:text-primary"
                          aria-label={`View details and costs for ${p.name}`}
                          title="Cost & Price History"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteProduct(p.id)}
                          className="text-muted hover:text-danger"
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Admin Product Detail & Costs Modal */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-border bg-surface p-6 space-y-4 max-h-[85vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs text-muted">{detailProduct.sku}</p>
                <h3 className="font-heading text-lg font-bold">{detailProduct.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setDetailProduct(null)}
                className="text-muted hover:text-text"
                aria-label="Close detail view"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {detailProduct.internal_note && (
              <div className="rounded-xl border border-border bg-bg p-3 text-xs">
                <p className="font-semibold text-muted">Internal Note</p>
                <p className="mt-0.5">{detailProduct.internal_note}</p>
              </div>
            )}

            {detailProduct.sell_in_packs_hint && (
              <p className="text-xs text-muted">
                Admin hint: Consider selling in packs (`sellInPacksHint: true`).
              </p>
            )}

            {detailProduct.compliance_cleared_at && (
              <p className="text-xs text-success">
                Compliance cleared by {detailProduct.compliance_cleared_by} at{" "}
                {detailProduct.compliance_cleared_at}
              </p>
            )}

            <div className="rounded-xl border border-border bg-bg p-4 space-y-2 text-xs">
              <p className="font-semibold text-sm">Admin-Only Cost Planning (`product_costs`)</p>
              {detailLoading ? (
                <p className="text-muted">Loading cost data...</p>
              ) : detailCost ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>Reference Price: ₹{detailCost.referencePriceInr}</div>
                  <div>Ex-GST Selling: ₹{detailCost.exGstSellingPrice}</div>
                  <div>Stretch Buy (ex-GST): ₹{detailCost.stretchBuyExGst}</div>
                  <div>Realistic Buy (ex-GST): ₹{detailCost.realisticBuyExGst}</div>
                  <div>Max Buy (ex-GST): ₹{detailCost.maxBuyExGst}</div>
                  <div className="col-span-2 text-muted">{detailCost.priceBasis}</div>
                </div>
              ) : (
                <p className="text-muted">No cost record in `product_costs` for this SKU.</p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-bg p-4 space-y-2 text-xs">
              <p className="font-semibold text-sm">Price History</p>
              {detailLoading ? (
                <p className="text-muted">Loading price history...</p>
              ) : detailHistory.length > 0 ? (
                <div className="space-y-1.5">
                  {detailHistory.map((h) => (
                    <div key={h.id} className="flex items-center justify-between border-b border-border/40 pb-1">
                      <span>
                        {formatINR(h.old_price_paise)} → {formatINR(h.new_price_paise)}
                      </span>
                      <span className="text-muted">
                        {h.changed_by} • {new Date(h.changed_at).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-muted">No price changes recorded yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
