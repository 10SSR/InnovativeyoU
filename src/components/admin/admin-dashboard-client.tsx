"use client";

import { useState } from "react";
import {
  LayoutDashboard,
  Package,
  ShoppingBag,
  Tag,
  Search,
  Settings,
  History,
  Plus,
  Trash2,
  FileDown,
  Layers,
  Activity,
} from "lucide-react";
import type { Category, Product } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { AdminKitsPanel } from "./admin-kits-panel";
import { AdminSearchHealthPanel } from "./admin-search-health-panel";

type AdminTab = "overview" | "products" | "kits" | "orders" | "coupons" | "synonyms" | "search-health" | "settings" | "audit";

export function AdminDashboardClient({
  initialProducts,
  categories,
  initialOrders,
  initialCoupons,
  initialSynonyms,
  initialConfig,
  topSearches,
  aiRequestsToday,
  auditLogs,
}: {
  initialProducts: Product[];
  categories: Category[];
  initialOrders: {
    id: string;
    order_number: string;
    status: string;
    payment_status: string;
    total_paise: number;
    tracking_number: string | null;
    created_at: string;
    profiles?: { full_name: string | null; email: string | null } | null;
  }[];
  initialCoupons: {
    id: string;
    code: string;
    discount_type: string;
    discount_value: number;
    min_order_paise: number;
    is_active: boolean;
  }[];
  initialSynonyms: { id: string; term: string; synonyms: string[] }[];
  initialConfig: { key: string; value: Record<string, unknown> }[];
  topSearches: { normalized_query: string; results_count: number }[];
  aiRequestsToday: number;
  auditLogs: { id: string; action: string; entity: string; entity_id: string | null; created_at: string }[];
}) {
  const [tab, setTab] = useState<AdminTab>("overview");
  const [products, setProducts] = useState(initialProducts);
  const [orders, setOrders] = useState(initialOrders);
  const [coupons, setCoupons] = useState(initialCoupons);
  const [synonyms, setSynonyms] = useState(initialSynonyms);

  // New Product Form
  const [newProd, setNewProd] = useState({
    sku: "",
    name: "",
    brand: "Generic",
    short_description: "",
    description: "",
    category_id: categories[0]?.id ?? "",
    price_rupees: "",
    mrp_rupees: "",
    stock_qty: "10",
  });

  // New Coupon
  const [newCoupon, setNewCoupon] = useState({
    code: "",
    discount_type: "percent" as "percent" | "flat_paise",
    discount_value: "10",
    min_order_rupees: "500",
  });

  // New Synonym
  const [newSynTerm, setNewSynTerm] = useState("");
  const [newSynList, setNewSynList] = useState("");

  // Settings JSON editors
  const [configTexts, setConfigTexts] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const c of initialConfig) {
      map[c.key] = JSON.stringify(c.value, null, 2);
    }
    return map;
  });

  const totalRevenuePaise = orders
    .filter((o) => o.payment_status === "paid")
    .reduce((sum, o) => sum + o.total_paise, 0);
  const lowStockProducts = products.filter((p) => p.stock_qty <= 5);

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sku: newProd.sku,
        name: newProd.name,
        brand: newProd.brand,
        short_description: newProd.short_description,
        description: newProd.description || newProd.short_description,
        category_id: newProd.category_id || null,
        price_paise: Math.round(Number(newProd.price_rupees) * 100),
        mrp_paise: Math.round(Number(newProd.mrp_rupees || newProd.price_rupees) * 100),
        stock_qty: Number(newProd.stock_qty),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      toast("Failed to create product", { description: data.error, type: "error" });
      return;
    }
    setProducts((prev) => [data.product, ...prev]);
    setNewProd({
      sku: "",
      name: "",
      brand: "Generic",
      short_description: "",
      description: "",
      category_id: categories[0]?.id ?? "",
      price_rupees: "",
      mrp_rupees: "",
      stock_qty: "10",
    });
    toast("Product created", { type: "success" });
  };

  const handleQuickStockUpdate = async (id: string, stock_qty: number) => {
    const res = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, stock_qty }),
    });
    if (res.ok) {
      setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, stock_qty } : p)));
      toast("Stock updated", { type: "success" });
    }
  };

  const handleDeleteProduct = async (id: string) => {
    const res = await fetch(`/api/admin/products?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setProducts((prev) => prev.filter((p) => p.id !== id));
      toast("Product deleted", { type: "info" });
    }
  };

  const handleExportProductsCsv = () => {
    const rows = [
      ["SKU", "Name", "Brand", "Price_INR", "MRP_INR", "Stock"],
      ...products.map((p) => [
        p.sku,
        `"${p.name.replace(/"/g, '""')}"`,
        p.brand,
        (p.price_paise / 100).toFixed(2),
        (p.mrp_paise / 100).toFixed(2),
        String(p.stock_qty),
      ]),
    ];
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "innovativeyou-catalogue.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleUpdateOrder = async (id: string, status: string, tracking_number: string) => {
    const res = await fetch("/api/admin/orders", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status, tracking_number: tracking_number || null }),
    });
    if (res.ok) {
      setOrders((prev) =>
        prev.map((o) => (o.id === id ? { ...o, status, tracking_number } : o))
      );
      toast("Order updated", { type: "success" });
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/coupons", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: newCoupon.code,
        discount_type: newCoupon.discount_type,
        discount_value:
          newCoupon.discount_type === "flat_paise"
            ? Math.round(Number(newCoupon.discount_value) * 100)
            : Number(newCoupon.discount_value),
        min_order_paise: Math.round(Number(newCoupon.min_order_rupees) * 100),
      }),
    });
    const data = await res.json();
    if (res.ok && data.coupon) {
      setCoupons((prev) => [data.coupon, ...prev]);
      setNewCoupon({ code: "", discount_type: "percent", discount_value: "10", min_order_rupees: "500" });
      toast("Coupon created", { type: "success" });
    } else {
      toast("Coupon failed", { description: data.error, type: "error" });
    }
  };

  const handleAddSynonym = async (e: React.FormEvent) => {
    e.preventDefault();
    const list = newSynList
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const res = await fetch("/api/admin/synonyms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term: newSynTerm, synonyms: list }),
    });
    const data = await res.json();
    if (res.ok && data.synonym) {
      setSynonyms((prev) => [
        data.synonym,
        ...prev.filter((s) => s.term !== data.synonym.term),
      ]);
      setNewSynTerm("");
      setNewSynList("");
      toast("Synonym saved", { type: "success" });
    }
  };

  const handleSaveConfig = async (key: string) => {
    try {
      const parsed = JSON.parse(configTexts[key] ?? "{}");
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key, value: parsed }),
      });
      if (!res.ok) throw new Error("Save failed");
      toast(`Saved ${key}`, { type: "success" });
    } catch {
      toast("Invalid JSON in setting", { type: "error" });
    }
  };

  const tabs: { key: AdminTab; label: string; Icon: typeof LayoutDashboard }[] = [
    { key: "overview", label: "Overview", Icon: LayoutDashboard },
    { key: "products", label: `Products (${products.length})`, Icon: Package },
    { key: "kits", label: "Kits & AI Drafts", Icon: Layers },
    { key: "orders", label: `Orders (${orders.length})`, Icon: ShoppingBag },
    { key: "coupons", label: "Coupons", Icon: Tag },
    { key: "synonyms", label: "Synonyms", Icon: Search },
    { key: "search-health", label: "Search Health", Icon: Activity },
    { key: "settings", label: "Settings", Icon: Settings },
    { key: "audit", label: "Audit Log", Icon: History },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {tabs.map((t) => (
          <Button
            key={t.key}
            type="button"
            size="sm"
            variant={tab === t.key ? "primary" : "ghost"}
            onClick={() => setTab(t.key)}
          >
            <t.Icon className="h-4 w-4" />
            {t.label}
          </Button>
        ))}
      </div>

      {tab === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs uppercase text-muted">Paid Revenue</CardTitle>
              </CardHeader>
              <CardContent className="font-heading text-2xl font-bold text-primary">
                {formatINR(totalRevenuePaise)}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs uppercase text-muted">Total Orders</CardTitle>
              </CardHeader>
              <CardContent className="font-heading text-2xl font-bold">
                {orders.length}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs uppercase text-muted">Low Stock Alerts</CardTitle>
              </CardHeader>
              <CardContent className="font-heading text-2xl font-bold text-warning">
                {lowStockProducts.length}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs uppercase text-muted">AI Requests Today</CardTitle>
              </CardHeader>
              <CardContent className="font-heading text-2xl font-bold text-ai">
                {aiRequestsToday}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Low Stock Components (&le; 5 units)</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {lowStockProducts.length === 0 ? (
                  <p className="text-muted">All products have healthy stock.</p>
                ) : (
                  lowStockProducts.map((p) => (
                    <div key={p.id} className="flex justify-between border-b border-border/60 pb-1.5">
                      <span>{p.name}</span>
                      <Badge variant="warning">{p.stock_qty} left</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Recent Searches</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {topSearches.length === 0 ? (
                  <p className="text-muted">No search logs recorded yet.</p>
                ) : (
                  topSearches.map((s, idx) => (
                    <div key={idx} className="flex justify-between border-b border-border/60 pb-1.5">
                      <span className="font-mono text-xs">{s.normalized_query}</span>
                      <span className="text-xs text-muted">{s.results_count} results</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {tab === "products" && (
        <div className="space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Add New Product</CardTitle>
              <Button variant="outline" size="sm" onClick={handleExportProductsCsv}>
                <FileDown className="h-4 w-4" />
                Export CSV
              </Button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateProduct} className="grid gap-3 sm:grid-cols-3">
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

          <Card>
            <CardContent className="pt-5 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-muted">
                    <th className="py-2">SKU</th>
                    <th className="py-2">Name</th>
                    <th className="py-2">Price</th>
                    <th className="py-2">Stock</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {products.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 font-mono">{p.sku}</td>
                      <td className="py-2.5 font-medium">{p.name}</td>
                      <td className="py-2.5 font-mono">{formatINR(p.price_paise)}</td>
                      <td className="py-2.5">
                        <input
                          type="number"
                          defaultValue={p.stock_qty}
                          onBlur={(e) => handleQuickStockUpdate(p.id, Number(e.target.value))}
                          className="w-16 rounded-lg border border-border bg-bg px-2 py-1 font-mono"
                          aria-label={`Stock for ${p.name}`}
                        />
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          className="text-muted hover:text-danger"
                          aria-label={`Delete ${p.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "kits" && <AdminKitsPanel />}

      {tab === "orders" && (
        <Card>
          <CardContent className="pt-5 space-y-3">
            {orders.length === 0 ? (
              <p className="text-sm text-muted">No orders placed yet.</p>
            ) : (
              orders.map((o) => (
                <div
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg p-3 text-xs"
                >
                  <div>
                    <p className="font-mono font-semibold">{o.order_number}</p>
                    <p className="text-muted">
                      {o.profiles?.email ?? "User"} &bull; {formatINR(o.total_paise)} &bull;{" "}
                      {o.payment_status.toUpperCase()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      defaultValue={o.status}
                      onChange={(e) =>
                        handleUpdateOrder(o.id, e.target.value, o.tracking_number ?? "")
                      }
                      className="h-8 rounded-lg border border-border bg-surface px-2"
                    >
                      {["pending", "confirmed", "packed", "shipped", "delivered", "cancelled", "refunded"].map(
                        (st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        )
                      )}
                    </select>
                    <input
                      type="text"
                      placeholder="Tracking #"
                      defaultValue={o.tracking_number ?? ""}
                      onBlur={(e) => handleUpdateOrder(o.id, o.status, e.target.value)}
                      className="h-8 w-32 rounded-lg border border-border bg-surface px-2 font-mono"
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}

      {tab === "coupons" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Create Coupon</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateCoupon} className="space-y-3">
                <Input
                  placeholder="Code (e.g. ROBO20)"
                  required
                  value={newCoupon.code}
                  onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newCoupon.discount_type}
                    onChange={(e) =>
                      setNewCoupon({
                        ...newCoupon,
                        discount_type: e.target.value as "percent" | "flat_paise",
                      })
                    }
                    className="h-10 rounded-xl border border-border bg-bg px-3 text-sm"
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="flat_paise">Flat (INR)</option>
                  </select>
                  <Input
                    type="number"
                    placeholder="Value"
                    required
                    value={newCoupon.discount_value}
                    onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: e.target.value })}
                  />
                </div>
                <Input
                  type="number"
                  placeholder="Min Order (INR)"
                  value={newCoupon.min_order_rupees}
                  onChange={(e) => setNewCoupon({ ...newCoupon, min_order_rupees: e.target.value })}
                />
                <Button type="submit" size="sm">
                  Create Coupon
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Active Coupons</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {coupons.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-xl border border-border bg-bg p-3">
                  <div>
                    <span className="font-mono font-bold text-primary">{c.code}</span>
                    <span className="ml-2 text-muted">
                      {c.discount_type === "percent"
                        ? `${c.discount_value}% off`
                        : `${formatINR(c.discount_value)} off`}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/admin/coupons?id=${c.id}`, { method: "DELETE" });
                      setCoupons((prev) => prev.filter((x) => x.id !== c.id));
                    }}
                    className="text-muted hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "synonyms" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Add Search Synonym</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddSynonym} className="space-y-3">
                <Input
                  placeholder="Term (e.g. uno)"
                  required
                  value={newSynTerm}
                  onChange={(e) => setNewSynTerm(e.target.value)}
                />
                <Input
                  placeholder="Comma-separated synonyms (e.g. arduino uno, atmega328p)"
                  required
                  value={newSynList}
                  onChange={(e) => setNewSynList(e.target.value)}
                />
                <Button type="submit" size="sm">
                  Save Synonym
                </Button>
              </form>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Configured Synonyms</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {synonyms.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-xl border border-border bg-bg p-3">
                  <div>
                    <span className="font-mono font-bold">{s.term}</span> &rarr;{" "}
                    <span className="text-muted">{s.synonyms.join(", ")}</span>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await fetch(`/api/admin/synonyms?id=${s.id}`, { method: "DELETE" });
                      setSynonyms((prev) => prev.filter((x) => x.id !== s.id));
                    }}
                    className="text-muted hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {tab === "search-health" && (
        <AdminSearchHealthPanel
          synonyms={synonyms}
          onSynonymAdded={(syn) =>
            setSynonyms((prev) => [syn, ...prev.filter((x) => x.id !== syn.id)])
          }
        />
      )}

      {tab === "settings" && (
        <div className="grid gap-4 md:grid-cols-2">
          {Object.entries(configTexts).map(([key, jsonText]) => (
            <Card key={key}>
              <CardHeader>
                <CardTitle className="font-mono text-sm">{key}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <textarea
                  rows={5}
                  value={jsonText}
                  onChange={(e) =>
                    setConfigTexts((prev) => ({ ...prev, [key]: e.target.value }))
                  }
                  className="w-full rounded-xl border border-border bg-bg p-3 font-mono text-xs"
                />
                <Button type="button" size="sm" onClick={() => handleSaveConfig(key)}>
                  Save {key}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {tab === "audit" && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Admin Audit Log</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {auditLogs.length === 0 ? (
              <p className="text-muted">No admin audit events recorded yet.</p>
            ) : (
              auditLogs.map((log) => (
                <div key={log.id} className="flex justify-between border-b border-border/60 py-2">
                  <span>
                    <strong className="font-mono text-primary">{log.action}</strong> on{" "}
                    <span className="font-mono">{log.entity}</span> ({log.entity_id ?? "-"})
                  </span>
                  <span className="text-muted">
                    {new Date(log.created_at).toLocaleString("en-IN")}
                  </span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
