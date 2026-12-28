"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Copy,
  Download,
  Printer,
  Share2,
  Trash2,
  Plus,
  Minus,
  Cpu,
  ListChecks,
  Check,
  Bell,
} from "lucide-react";
import {
  usePartsListStore,
  buildPartsListCsv,
  buildPartsListText,
  encodeSharePayload,
  decodeSharePayload,
  type PartsListItem,
} from "@/stores/parts-list-store";
import { useAuth } from "@/hooks/use-auth";
import { toast } from "@/components/ui/toast";
import { NotifyMeForm } from "@/components/shop/notify-me-button";

export function PartsListClient() {
  const searchParams = useSearchParams();
  const sharedParam = searchParams.get("shared");
  const isReadOnlyShared = Boolean(sharedParam);

  const { user } = useAuth();
  const {
    items,
    synced,
    removeItem,
    updateQuantity,
    updateNotes,
    updateUserPrice,
    mergeItems,
    clear,
  } = usePartsListStore();

  const [copied, setCopied] = useState(false);
  const [showNotify, setShowNotify] = useState(false);
  const [syncing, setSyncing] = useState(false);

  const sharedItems = useMemo<PartsListItem[]>(
    () => (sharedParam ? decodeSharePayload(sharedParam) : []),
    [sharedParam]
  );

  const activeItems = isReadOnlyShared ? sharedItems : items;

  // Merge guest localStorage list with Firestore on sign-in
  useEffect(() => {
    if (isReadOnlyShared || !user || synced) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setSyncing(true);
    });
    fetch("/api/parts-list")
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (cancelled) return;
        const merged = mergeItems(Array.isArray(data.items) ? data.items : []);
        await fetch("/api/parts-list", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: merged }),
        });
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setSyncing(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user, synced, isReadOnlyShared, mergeItems]);

  // Persist changes to Firestore when signed in
  useEffect(() => {
    if (isReadOnlyShared || !user || !synced) return;
    const t = setTimeout(() => {
      fetch("/api/parts-list", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items }),
      }).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [items, user, synced, isReadOnlyShared]);

  const userTotal = useMemo(() => {
    let total = 0;
    let pricedCount = 0;
    for (const item of activeItems) {
      if (item.userPriceInr !== null && Number.isFinite(item.userPriceInr)) {
        total += item.userPriceInr * item.quantity;
        pricedCount += 1;
      }
    }
    return { total: Math.round(total * 100) / 100, pricedCount, totalCount: activeItems.length };
  }, [activeItems]);

  async function handleCopyList() {
    const text = buildPartsListText(activeItems);
    await navigator.clipboard.writeText(text).catch(() => {});
    setCopied(true);
    toast("Parts list copied to clipboard", { type: "success" });
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadCsv() {
    const csv = buildPartsListCsv(activeItems);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "my-parts-list.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleShareLink() {
    const encoded = encodeSharePayload(activeItems);
    const shareUrl = `${window.location.origin}/parts-list?shared=${encoded}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    toast("Read-only share link copied to clipboard", { type: "success" });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6" data-testid="parts-list-page">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <ListChecks className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {isReadOnlyShared ? "Shared parts list" : "My parts list"}
            </h1>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {isReadOnlyShared
              ? "Read-only list shared with you. Enter your own prices in your copy to estimate cost."
              : "Our shop is coming soon. Build your personal list here, note the specs to look for, and optionally type your own price per part."}
          </p>
        </div>

        {activeItems.length > 0 && (
          <div className="flex flex-wrap gap-2 print:hidden">
            <button
              type="button"
              onClick={handleCopyList}
              data-testid="parts-list-copy"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted"
            >
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy list"}
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              data-testid="parts-list-csv"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted"
            >
              <Download className="h-3.5 w-3.5" />
              Download CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              data-testid="parts-list-print"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted"
            >
              <Printer className="h-3.5 w-3.5" />
              Print / Save PDF
            </button>
            <button
              type="button"
              onClick={handleShareLink}
              data-testid="parts-list-share"
              className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground hover:bg-muted"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share link
            </button>
            <button
              type="button"
              onClick={() => setShowNotify((v) => !v)}
              data-testid="parts-list-notify"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-primary-fg hover:opacity-90"
            >
              <Bell className="h-3.5 w-3.5" />
              Notify me for these parts
            </button>
          </div>
        )}
      </div>

      {!isReadOnlyShared && !user && activeItems.length > 0 && (
        <div
          className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3 text-xs text-foreground"
          data-testid="parts-list-guest-prompt"
        >
          <span>Saved on this device only. Sign in to sync your parts list across devices.</span>
          <Link href="/sign-in?next=/parts-list" className="font-semibold text-primary hover:underline">
            Sign in to save →
          </Link>
        </div>
      )}

      {syncing && (
        <p className="mb-4 text-xs text-muted-foreground">Syncing your saved parts list...</p>
      )}

      {showNotify && activeItems.length > 0 && (
        <div className="mb-6 rounded-2xl border border-border bg-card p-5">
          <h2 className="mb-2 text-sm font-semibold text-foreground">
            Notify me when these parts are available
          </h2>
          <NotifyMeForm
            productIds={activeItems.map((i) => i.productId)}
            defaultCategories={Array.from(
              new Set(activeItems.map((i) => i.category).filter((c): c is string => Boolean(c)))
            )}
            source="parts-list"
          />
        </div>
      )}

      {activeItems.length === 0 ? (
        <div
          className="rounded-2xl border border-dashed border-border bg-card p-12 text-center"
          data-testid="parts-list-empty"
        >
          <Cpu className="mx-auto h-10 w-10 text-muted-foreground/50" />
          <h2 className="mt-3 text-lg font-semibold text-foreground">Your parts list is empty</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Browse the catalogue or ask IU to plan a build and add parts to your list.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <Link
              href="/shop"
              className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-fg hover:opacity-90"
            >
              Browse parts
            </Link>
            <Link
              href="/ai"
              className="rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-muted"
            >
              Ask IU
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {activeItems.map((item) => (
            <div
              key={item.productId}
              data-testid={`parts-list-item-${item.productId}`}
              className="rounded-2xl border border-border bg-card p-4"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted/40">
                  {item.imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.imageUrl} alt={item.name} className="h-full w-full object-cover" />
                  ) : (
                    <Cpu className="h-6 w-6 text-muted-foreground" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      {item.slug ? (
                        <Link
                          href={`/products/${item.slug}`}
                          className="font-semibold text-foreground hover:text-primary"
                        >
                          {item.name}
                        </Link>
                      ) : (
                        <span className="font-semibold text-foreground">{item.name}</span>
                      )}
                      {item.category && (
                        <span className="ml-2 text-xs text-muted-foreground">{item.category}</span>
                      )}
                    </div>
                    {!isReadOnlyShared && (
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId)}
                        aria-label={`Remove ${item.name}`}
                        className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-destructive print:hidden"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>

                  <p className="text-xs text-muted-foreground">
                    <strong className="text-foreground">Spec to look for:</strong>{" "}
                    {item.specSummary || "Check product datasheet / pinout and voltage rating"}
                  </p>

                  <div className="grid gap-3 pt-1 sm:grid-cols-3">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground">Qty:</span>
                      {isReadOnlyShared ? (
                        <span className="font-mono text-sm font-semibold">{item.quantity}</span>
                      ) : (
                        <div className="inline-flex items-center rounded-lg border border-border bg-background">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                            className="p-1.5 hover:text-primary"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={999}
                            value={item.quantity}
                            onChange={(e) =>
                              updateQuantity(item.productId, parseInt(e.target.value, 10) || 1)
                            }
                            data-testid={`parts-list-qty-${item.productId}`}
                            className="w-12 bg-transparent text-center font-mono text-xs outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                            className="p-1.5 hover:text-primary"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <label
                        htmlFor={`price-${item.productId}`}
                        className="shrink-0 text-xs text-muted-foreground"
                      >
                        My price (optional):
                      </label>
                      {isReadOnlyShared ? (
                        <span className="font-mono text-xs">
                          {item.userPriceInr !== null ? `${item.userPriceInr} INR` : "—"}
                        </span>
                      ) : (
                        <input
                          id={`price-${item.productId}`}
                          type="number"
                          min={0}
                          step="any"
                          placeholder="Enter yours"
                          value={item.userPriceInr ?? ""}
                          onChange={(e) => {
                            const val = e.target.value.trim();
                            updateUserPrice(
                              item.productId,
                              val === "" ? null : Math.max(0, Number(val))
                            );
                          }}
                          data-testid={`parts-list-user-price-${item.productId}`}
                          className="w-28 rounded-lg border border-border bg-background px-2 py-1 font-mono text-xs outline-none focus:border-primary"
                        />
                      )}
                    </div>

                    <div>
                      <input
                        type="text"
                        readOnly={isReadOnlyShared}
                        placeholder="Notes (optional)"
                        value={item.notes}
                        onChange={(e) => updateNotes(item.productId, e.target.value)}
                        data-testid={`parts-list-note-${item.productId}`}
                        className="w-full rounded-lg border border-border bg-background px-2 py-1 text-xs outline-none focus:border-primary"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}

          <div
            className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-muted/40 p-5"
            data-testid="parts-list-user-total-box"
          >
            <div>
              <p className="text-sm font-semibold text-foreground">
                Personal estimate (from prices you typed)
              </p>
              <p className="text-xs text-muted-foreground">
                {userTotal.pricedCount > 0
                  ? `Calculated from ${userTotal.pricedCount} of ${userTotal.totalCount} items where you entered a price. InnovativeyoU does not sell these items yet.`
                  : "No prices entered yet. Type your own price per part above to calculate a personal total."}
              </p>
            </div>
            <div className="flex items-center gap-4">
              <span className="font-mono text-xl font-bold text-foreground" data-testid="parts-list-user-total">
                {userTotal.pricedCount > 0 ? `${userTotal.total.toFixed(2)} INR` : "—"}
              </span>
              {!isReadOnlyShared && (
                <button
                  type="button"
                  onClick={clear}
                  className="text-xs text-muted-foreground hover:text-destructive print:hidden"
                >
                  Clear list
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
