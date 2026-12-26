"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Users } from "lucide-react";

interface WaitlistResponse {
  total: number;
  enoughData: boolean;
  minSample: number;
  productCounts: Array<{ productId: string; count: number }>;
  categoryCounts: Array<{ category: string; count: number }>;
  entries: Array<{
    id: string;
    email: string;
    productIds: string[];
    categories: string[];
    note: string;
    source: string;
    createdAt: string;
  }>;
}

export function AdminShopWaitlistClient() {
  const [data, setData] = useState<WaitlistResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/shop-waitlist")
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json?.error ?? "Failed to load waitlist");
        setData(json);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Failed to load"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6" data-testid="admin-shop-waitlist-page">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <Link
          href="/admin/shop"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Shop Mode Control
        </Link>
        <a
          href="/api/admin/shop-waitlist?format=csv"
          data-testid="waitlist-export-csv"
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </a>
      </div>

      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-foreground">Shop Launch Waitlist</h1>
          <p className="text-sm text-muted-foreground">
            Real demand data from &ldquo;Notify me&rdquo; requests. Small samples show &ldquo;not
            enough data&rdquo;.
          </p>
        </div>
      </div>

      {loading && <p className="text-sm text-muted-foreground">Loading waitlist...</p>}
      {error && <p className="text-sm text-destructive">{error}</p>}

      {data && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-border bg-card p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Total real requests
            </p>
            <p className="mt-1 text-3xl font-bold text-foreground" data-testid="waitlist-total">
              {data.enoughData ? data.total : "Not enough data"}
            </p>
            {!data.enoughData && (
              <p className="mt-1 text-xs text-muted-foreground">
                Fewer than {data.minSample} submissions so far. Breakdown charts stay hidden for
                small samples.
              </p>
            )}
          </div>

          {data.enoughData && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold text-foreground">Top requested categories</h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {data.categoryCounts.length === 0 ? (
                    <li className="text-muted-foreground">No categories selected yet.</li>
                  ) : (
                    data.categoryCounts.map((c) => (
                      <li key={c.category} className="flex items-center justify-between gap-2">
                        <span className="truncate">{c.category}</span>
                        <span className="font-mono font-semibold">{c.count}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
              <div className="rounded-2xl border border-border bg-card p-5">
                <h2 className="text-sm font-semibold text-foreground">Top requested products</h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {data.productCounts.length === 0 ? (
                    <li className="text-muted-foreground">No specific products tagged yet.</li>
                  ) : (
                    data.productCounts.slice(0, 15).map((p) => (
                      <li key={p.productId} className="flex items-center justify-between gap-2">
                        <span className="truncate font-mono text-xs">{p.productId}</span>
                        <span className="font-mono font-semibold">{p.count}</span>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="mb-3 text-sm font-semibold text-foreground">Newest requests</h2>
            {data.entries.length === 0 ? (
              <p className="text-sm text-muted-foreground">No waitlist requests yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="py-2 pr-4">Email</th>
                      <th className="py-2 pr-4">Source</th>
                      <th className="py-2 pr-4">Categories / Parts</th>
                      <th className="py-2 pr-4">Note</th>
                      <th className="py-2">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {data.entries.map((e) => (
                      <tr key={e.id}>
                        <td className="py-2.5 pr-4 font-mono">{e.email}</td>
                        <td className="py-2.5 pr-4">{e.source}</td>
                        <td className="py-2.5 pr-4">
                          {[...e.categories, ...e.productIds].join(", ") || "—"}
                        </td>
                        <td className="py-2.5 pr-4 max-w-xs truncate">{e.note || "—"}</td>
                        <td className="py-2.5 whitespace-nowrap text-muted-foreground">
                          {e.createdAt ? new Date(e.createdAt).toLocaleDateString() : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
