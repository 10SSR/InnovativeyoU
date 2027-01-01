"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  XCircle,
  Plus,
  Trash2,
  Cpu,
  Zap,
} from "lucide-react";
import type { Product } from "@/types/domain";
import type { CompatReport, CompatVerdict } from "@/lib/compat/types";
import { useCartStore } from "@/stores/cart-store";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const VERDICT_META: Record<
  CompatVerdict,
  { label: string; variant: "success" | "warning" | "muted" | "danger"; Icon: typeof CheckCircle2 }
> = {
  verified: { label: "Verified Compatible", variant: "success", Icon: CheckCircle2 },
  possible: { label: "Possible (Check Notes)", variant: "warning", Icon: AlertTriangle },
  needs_checking: { label: "Needs Checking", variant: "muted", Icon: HelpCircle },
  incompatible: { label: "Incompatible", variant: "danger", Icon: XCircle },
};

export function CompatibilityChecker({
  allProducts,
  initialSelectedSlugs = [],
  fromCart = false,
}: {
  allProducts: Product[];
  initialSelectedSlugs?: string[];
  fromCart?: boolean;
}) {
  const cartItems = useCartStore((s) => s.items);
  const [selectedIds, setSelectedIds] = useState<string[]>(() => {
    if (fromCart && cartItems.length > 0) {
      return cartItems.map((c) => c.productId);
    }
    if (initialSelectedSlugs.length > 0) {
      return allProducts
        .filter((p) => initialSelectedSlugs.includes(p.slug))
        .map((p) => p.id);
    }
    return [];
  });
  const [pickerSlug, setPickerSlug] = useState("");
  const [report, setReport] = useState<CompatReport | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (selectedIds.length === 0) return;
    let cancelled = false;
    fetch("/api/compatibility/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productIds: selectedIds }),
    })
      .then(async (res) => {
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as CompatReport;
        if (!cancelled) setReport(data);
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedIds]);

  const updateSelected = (updater: (prev: string[]) => string[]) => {
    setSelectedIds((prev) => {
      const next = updater(prev);
      if (next.length === 0) {
        setReport(null);
        setChecking(false);
      } else {
        setChecking(true);
      }
      return next;
    });
  };

  const addComponentBySlug = (slug: string) => {
    const found = allProducts.find((p) => p.slug === slug);
    if (found) {
      updateSelected((prev) => (prev.includes(found.id) ? prev : [...prev, found.id]));
    }
    setPickerSlug("");
  };

  const selectedProducts = allProducts.filter((p) => selectedIds.includes(p.id));

  return (
    <div className="grid gap-8 lg:grid-cols-[380px_1fr]">
      <Card className="h-fit">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-primary" />
            Selected Components ({selectedProducts.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <select
              value={pickerSlug}
              onChange={(e) => setPickerSlug(e.target.value)}
              aria-label="Choose a component to add"
              className="h-10 flex-1 rounded-xl border border-border bg-bg px-3 text-sm text-text"
            >
              <option value="">Select component...</option>
              {allProducts.map((p) => (
                <option key={p.id} value={p.slug}>
                  {p.name}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="icon"
              disabled={!pickerSlug}
              onClick={() => pickerSlug && addComponentBySlug(pickerSlug)}
              aria-label="Add component"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>

          {cartItems.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full"
              onClick={() => updateSelected(() => cartItems.map((c) => c.productId))}
            >
              Load from Cart ({cartItems.length})
            </Button>
          )}

          {selectedProducts.length === 0 ? (
            <p className="text-xs text-muted py-4 text-center">
              Pick at least 2 parts (e.g. ESP32 DevKit + HC-SR04 + Motor Driver) to run electrical
              rule checks.
            </p>
          ) : (
            <div className="space-y-2">
              {selectedProducts.map((prod) => (
                <div
                  key={prod.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium">{prod.name}</span>
                  <button
                    type="button"
                    onClick={() =>
                      updateSelected((prev) => prev.filter((id) => id !== prod.id))
                    }
                    className="text-muted hover:text-danger"
                    aria-label={`Remove ${prod.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div className="space-y-4">
        {!report && !checking && (
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="text-base">What gets checked</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm text-muted">
                Add two or more components on the left to run deterministic electrical rules before
                you wire anything up. Missing or unverified specs are always flagged as{" "}
                <strong className="text-text">Needs Checking</strong>.
              </p>
              <div className="grid gap-3 sm:grid-cols-3 text-xs">
                <div className="rounded-xl border border-border bg-bg p-3.5 space-y-1">
                  <Zap className="h-4 w-4 text-primary" />
                  <p className="font-semibold text-text">Voltage &amp; Logic Levels</p>
                  <p className="text-muted">Catches 5V sensors wired to 3.3V GPIOs.</p>
                </div>
                <div className="rounded-xl border border-border bg-bg p-3.5 space-y-1">
                  <Cpu className="h-4 w-4 text-primary" />
                  <p className="font-semibold text-text">Current &amp; Drivers</p>
                  <p className="text-muted">Checks typical/stall current against drivers.</p>
                </div>
                <div className="rounded-xl border border-border bg-bg p-3.5 space-y-1">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <p className="font-semibold text-text">Safety Notes</p>
                  <p className="text-muted">Flags missing level shifters or protection parts.</p>
                </div>
              </div>
              {allProducts.length >= 2 && (
                <div className="pt-2 border-t border-border/60">
                  <p className="text-xs font-medium text-muted mb-2">Quick-add popular parts:</p>
                  <div className="flex flex-wrap gap-2">
                    {allProducts.slice(0, 6).map((p) => {
                      const added = selectedIds.includes(p.id);
                      return (
                        <Button
                          key={p.id}
                          type="button"
                          size="sm"
                          variant={added ? "secondary" : "outline"}
                          disabled={added}
                          onClick={() => addComponentBySlug(p.slug)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          {p.name}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {checking && (
          <div className="rounded-2xl border border-border bg-surface p-6 text-sm text-muted">
            Running deterministic electrical checks...
          </div>
        )}

        {report && !checking && (
          <>
            <Card>
              <CardContent className="pt-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    {(() => {
                      const meta = VERDICT_META[report.overallVerdict];
                      const Icon = meta.Icon;
                      return (
                        <Badge variant={meta.variant} className="text-sm px-3 py-1">
                          <Icon className="h-4 w-4" />
                          {meta.label}
                        </Badge>
                      );
                    })()}
                  </div>
                  <p className="text-sm text-muted pt-1">{report.summary}</p>
                </div>
                <div className="flex gap-4 text-xs font-mono">
                  <div className="rounded-xl border border-border bg-bg px-3 py-2">
                    <span className="block text-muted">Typical Draw</span>
                    <span className="text-sm font-bold text-text">
                      {report.totalTypicalCurrentMa} mA
                    </span>
                  </div>
                  <div className="rounded-xl border border-border bg-bg px-3 py-2">
                    <span className="block text-muted">Peak / Stall</span>
                    <span className="text-sm font-bold text-accent">
                      {report.totalPeakCurrentMa} mA
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="space-y-3">
              {report.checks.map((chk) => {
                const meta = VERDICT_META[chk.verdict];
                const Icon = meta.Icon;
                return (
                  <div
                    key={chk.id}
                    className="rounded-2xl border border-border bg-surface p-4 space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge variant={meta.variant}>
                          <Icon className="h-3.5 w-3.5" />
                          {meta.label}
                        </Badge>
                        <h3 className="font-heading text-sm font-semibold">{chk.title}</h3>
                      </div>
                      {chk.numbers && (
                        <span className="font-mono text-xs text-muted">{chk.numbers}</span>
                      )}
                    </div>
                    <p className="text-xs text-muted leading-relaxed">{chk.reason}</p>
                    {chk.suggestedFix && (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-bg px-3 py-2 text-xs">
                        <span className="flex items-center gap-1.5 text-text">
                          <Zap className="h-3.5 w-3.5 text-primary" />
                          {chk.suggestedFix}
                        </span>
                        {chk.fixProductSlug && (
                          <div className="flex items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => addComponentBySlug(chk.fixProductSlug!)}
                            >
                              Add Fix to Check
                            </Button>
                            <Link
                              href={`/products/${chk.fixProductSlug}`}
                              className="text-primary hover:underline"
                            >
                              View Part
                            </Link>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
