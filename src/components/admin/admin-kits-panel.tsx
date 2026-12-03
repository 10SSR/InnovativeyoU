"use client";

import { useEffect, useState } from "react";
import { Sparkles, Layers, CheckCircle2, Archive, Trash2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

interface AdminKitRow {
  id: string;
  name: string;
  slug: string;
  level: string;
  sizeClass?: string;
  performanceTier?: string;
  status?: "draft" | "published" | "archived";
  is_active: boolean;
  createdBy?: string;
  items?: { product_id: string; quantity: number }[];
  missing_parts?: string[];
  compat_verdict?: string;
}

interface MissingDataReport {
  missingProductData: { id: string; sku: string; name: string; missing: string[] }[];
  blockedKits: {
    id: string;
    name: string;
    status: string;
    missing_parts: string[];
    out_of_stock_items: string[];
  }[];
  summary: {
    totalProducts: number;
    productsMissingData: number;
    blockedKitsCount: number;
  };
}

export function AdminKitsPanel() {
  const [kits, setKits] = useState<AdminKitRow[]>([]);
  const [report, setReport] = useState<MissingDataReport | null>(null);
  const [loading, setLoading] = useState(true);

  const [idea, setIdea] = useState("");
  const [level, setLevel] = useState<"beginner" | "intermediate" | "advanced">("beginner");
  const [sizeClass, setSizeClass] = useState<"micro" | "small" | "medium" | "large">("small");
  const [budgetInr, setBudgetInr] = useState("2000");
  const [solderingAllowed, setSolderingAllowed] = useState(false);
  const [generateAllTiers, setGenerateAllTiers] = useState(false);
  const [generating, setGenerating] = useState(false);

  const refreshData = async () => {
    const [kitsRes, repRes] = await Promise.all([
      fetch("/api/admin/kits"),
      fetch("/api/admin/reports/missing-data"),
    ]);
    if (kitsRes.ok) {
      const kd = await kitsRes.json();
      setKits(kd.kits ?? []);
    }
    if (repRes.ok) {
      setReport(await repRes.json());
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetch("/api/admin/kits"), fetch("/api/admin/reports/missing-data")])
      .then(async ([kitsRes, repRes]) => {
        if (!active) return;
        if (kitsRes.ok) {
          const kd = await kitsRes.json();
          setKits(kd.kits ?? []);
        }
        if (repRes.ok) {
          setReport(await repRes.json());
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!idea.trim()) return;
    setGenerating(true);
    try {
      const res = await fetch("/api/admin/kits/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectIdea: idea,
          experienceLevel: level,
          sizeClass,
          budgetInr: budgetInr ? Number(budgetInr) : undefined,
          solderingAllowed,
          generateAllTiers,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast(`Created ${data.drafts?.length ?? 1} draft kit(s) for review`, { type: "success" });
      setIdea("");
      await refreshData();
    } catch (err) {
      toast("Generation failed", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setGenerating(false);
    }
  };

  const handleStatusChange = async (id: string, status: "published" | "draft" | "archived") => {
    const res = await fetch("/api/admin/kits", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    if (res.ok) {
      toast(`Kit marked ${status}`, { type: "success" });
      await refreshData();
    } else {
      toast("Failed to update kit", { type: "error" });
    }
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/admin/kits?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      toast("Kit deleted", { type: "success" });
      await refreshData();
    }
  };

  return (
    <div className="space-y-6">
      {/* AI Kit Generator */}
      <Card className="border-ai/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-ai">
            <Sparkles className="h-5 w-5" />
            Generate Kit with AI (Saved as Draft)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleGenerate} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div className="sm:col-span-2 lg:col-span-3">
              <Input
                value={idea}
                onChange={(e) => setIdea(e.target.value)}
                placeholder="Project idea (e.g. 'Solar-powered weather station for students')"
                required
              />
            </div>
            <select
              value={level}
              onChange={(e) => setLevel(e.target.value as typeof level)}
              className="h-10 rounded-xl border border-border bg-bg px-3 text-sm"
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            <select
              value={sizeClass}
              onChange={(e) => setSizeClass(e.target.value as typeof sizeClass)}
              className="h-10 rounded-xl border border-border bg-bg px-3 text-sm"
            >
              <option value="micro">Micro</option>
              <option value="small">Small</option>
              <option value="medium">Medium</option>
              <option value="large">Large</option>
            </select>
            <Input
              type="number"
              value={budgetInr}
              onChange={(e) => setBudgetInr(e.target.value)}
              placeholder="Budget (₹)"
            />

            <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={solderingAllowed}
                    onChange={(e) => setSolderingAllowed(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  <span>Soldering allowed</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={generateAllTiers}
                    onChange={(e) => setGenerateAllTiers(e.target.checked)}
                    className="rounded border-border accent-primary"
                  />
                  <span>Generate Basic + Standard + Pro tiers</span>
                </label>
              </div>
              <Button type="submit" variant="ai" disabled={generating}>
                <Sparkles className="h-4 w-4" />
                {generating ? "Generating Draft..." : "Generate Draft Kit"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Kits List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            All Kits &amp; AI Drafts ({kits.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-32 animate-pulse rounded-xl bg-surface-2" />
          ) : (
            <div className="divide-y divide-border">
              {kits.map((k) => {
                const st = k.status ?? (k.is_active ? "published" : "draft");
                return (
                  <div
                    key={k.id}
                    className="flex flex-wrap items-center justify-between gap-4 py-3 text-sm"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-text">{k.name}</span>
                        <Badge
                          variant={
                            st === "published"
                              ? "success"
                              : st === "draft"
                                ? "warning"
                                : "muted"
                          }
                          className="capitalize"
                        >
                          {st}
                        </Badge>
                        {k.createdBy === "ai" && <Badge variant="ai">AI Draft</Badge>}
                        {k.compat_verdict && (
                          <Badge variant="muted">Compat: {k.compat_verdict}</Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted">
                        {k.items?.length ?? 0} real parts &bull; {k.level} &bull; {k.sizeClass ?? "any"}
                        {k.missing_parts && k.missing_parts.length > 0 && (
                          <span className="ml-2 text-warning">
                            Missing: {k.missing_parts.join(", ")}
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {st !== "published" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleStatusChange(k.id, "published")}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                          Publish
                        </Button>
                      )}
                      {st === "published" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleStatusChange(k.id, "archived")}
                        >
                          <Archive className="h-3.5 w-3.5" />
                          Archive
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => handleDelete(k.id)}
                        aria-label={`Delete ${k.name}`}
                      >
                        <Trash2 className="h-4 w-4 text-danger" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Missing Filter Data Report */}
      {report && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-warning" />
              Missing Filter Data &amp; Blocked Kits Report
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <p className="text-muted">
              Products missing structured filter attributes:{" "}
              <strong className="text-text">{report.summary.productsMissingData}</strong> of{" "}
              {report.summary.totalProducts} &bull; Blocked kits:{" "}
              <strong className="text-text">{report.summary.blockedKitsCount}</strong>
            </p>
            {report.blockedKits.length > 0 && (
              <div className="space-y-1.5">
                <p className="font-semibold text-warning">Blocked / Draft Kits:</p>
                {report.blockedKits.map((bk) => (
                  <div key={bk.id} className="rounded-lg border border-border bg-bg p-2">
                    <span className="font-medium text-text">{bk.name}</span> ({bk.status}):{" "}
                    <span className="text-muted">
                      {[...bk.missing_parts, ...bk.out_of_stock_items].join(", ")}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
