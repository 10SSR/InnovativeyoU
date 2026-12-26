"use client";

import { useState } from "react";
import Link from "next/link";
import { Store, ShieldCheck, AlertTriangle, ArrowLeft } from "lucide-react";
import type { ShopMode } from "@/lib/shop-mode";

interface AdminShopToggleProps {
  initialMode: ShopMode;
  envMode: ShopMode;
  initialUpdatedAt: string | null;
  initialUpdatedBy: string | null;
}

export function AdminShopToggle({
  initialMode,
  envMode,
  initialUpdatedAt,
  initialUpdatedBy,
}: AdminShopToggleProps) {
  const [mode, setMode] = useState<ShopMode>(initialMode);
  const [updatedAt, setUpdatedAt] = useState<string | null>(initialUpdatedAt);
  const [updatedBy, setUpdatedBy] = useState<string | null>(initialUpdatedBy);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleToggle(nextMode: ShopMode) {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/shop", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: nextMode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Could not update shop mode");
        return;
      }
      setMode(data.mode);
      setUpdatedAt(data.updatedAt ?? null);
      setUpdatedBy(data.updatedBy ?? null);
      setMessage(
        data.mode === "live"
          ? "Shop is now LIVE. Only products with priceVerified: true will show prices."
          : "Shop is now in COMING SOON mode. Prices, stock, cart and checkout are disabled."
      );
    } catch {
      setError("Network error while updating shop mode.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6" data-testid="admin-shop-page">
      <div className="mb-6 flex items-center justify-between gap-4">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Admin
        </Link>
        <Link
          href="/admin/shop-waitlist"
          className="text-sm font-medium text-primary hover:underline"
        >
          View Waitlist →
        </Link>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Store className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Shop Mode Control</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Single switch stored in Firestore <code>siteConfig/shop</code>. Environment fallback:{" "}
              <code>{envMode}</code>.
            </p>
          </div>
        </div>

        <div
          className="mt-6 rounded-xl border border-border bg-muted/40 p-4"
          data-testid="admin-shop-status"
        >
          <div className="flex items-center justify-between gap-4">
            <span className="text-sm font-medium text-muted-foreground">Current effective mode</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                mode === "live"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-300"
              }`}
            >
              {mode === "live" ? "LIVE" : "COMING SOON"}
            </span>
          </div>
          {(updatedAt || updatedBy) && (
            <p className="mt-2 text-xs text-muted-foreground">
              Last updated {updatedAt ? new Date(updatedAt).toLocaleString() : "—"}
              {updatedBy ? ` by ${updatedBy}` : ""}
            </p>
          )}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            disabled={saving || mode === "coming_soon"}
            onClick={() => handleToggle("coming_soon")}
            data-testid="shop-mode-set-coming-soon"
            className={`rounded-xl border p-4 text-left transition ${
              mode === "coming_soon"
                ? "border-amber-500 bg-amber-500/10"
                : "border-border hover:bg-muted/50"
            } disabled:opacity-60`}
          >
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              Coming soon (safe default)
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Catalogue shows photos, names &amp; specs only. No prices, stock, cart, or checkout.
              All buy APIs return <code>403 shop_not_live</code>.
            </p>
          </button>

          <button
            type="button"
            disabled={saving || mode === "live"}
            onClick={() => handleToggle("live")}
            data-testid="shop-mode-set-live"
            className={`rounded-xl border p-4 text-left transition ${
              mode === "live"
                ? "border-emerald-500 bg-emerald-500/10"
                : "border-border hover:bg-muted/50"
            } disabled:opacity-60`}
          >
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <AlertTriangle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Live selling
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Enables cart &amp; checkout. Prices still show ONLY for products with{" "}
              <code>priceVerified: true</code>.
            </p>
          </button>
        </div>

        {message && (
          <p className="mt-4 rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-700 dark:text-emerald-300">
            {message}
          </p>
        )}
        {error && (
          <p className="mt-4 rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        <div className="mt-6 rounded-xl border border-border bg-background p-4 text-xs text-muted-foreground">
          <p className="font-semibold text-foreground">Checklist before switching to Live:</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            <li>Verify real supplier rates and GST-inclusive prices for every SKU.</li>
            <li>Set <code>priceVerified: true</code> only on reviewed products.</li>
            <li>Verify stock quantities, shipping rules, and Razorpay production keys.</li>
            <li>Confirm WPC / BIS compliance notes on wireless and lithium products.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
