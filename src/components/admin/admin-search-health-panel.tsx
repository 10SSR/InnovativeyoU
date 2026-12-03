"use client";

import { useEffect, useState } from "react";
import { Activity, Plus, RefreshCw, Save, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

interface TypoEntry {
  query: string;
  correctedQuery: string;
  stepUsed: number;
  count: number;
  avgResults: number;
  clickedItem: string | null;
}

interface FallbackQueryEntry {
  query: string;
  stepUsed: number;
  count: number;
  lastSeen: string;
}

export function AdminSearchHealthPanel({
  synonyms,
  onSynonymAdded,
}: {
  synonyms: { id: string; term: string; synonyms: string[] }[];
  onSynonymAdded: (syn: { id: string; term: string; synonyms: string[] }) => void;
}) {
  const [loading, setLoading] = useState(true);
  const [totalLogged, setTotalLogged] = useState(0);
  const [typos, setTypos] = useState<TypoEntry[]>([]);
  const [fallbacks, setFallbacks] = useState<FallbackQueryEntry[]>([]);
  const [fallbackKitIds, setFallbackKitIds] = useState("");
  const [fallbackProductIds, setFallbackProductIds] = useState("");
  const [customTargets, setCustomTargets] = useState<Record<string, string>>({});
  const [savingFallback, setSavingFallback] = useState(false);

  const loadHealth = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/search-health");
      if (!res.ok) throw new Error("Failed");
      const data = (await res.json()) as {
        totalLogged: number;
        topTyposCorrected: TypoEntry[];
        fallbackQueries: FallbackQueryEntry[];
        fallbackConfig: { kitIds: string[]; productIds: string[] };
      };
      setTotalLogged(data.totalLogged ?? 0);
      setTypos(data.topTyposCorrected ?? []);
      setFallbacks(data.fallbackQueries ?? []);
      setFallbackKitIds((data.fallbackConfig?.kitIds ?? []).join(", "));
      setFallbackProductIds((data.fallbackConfig?.productIds ?? []).join(", "));
    } catch {
      toast("Could not load search health", { type: "error" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    fetch("/api/admin/search-health")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("Failed"))))
      .then(
        (data: {
          totalLogged: number;
          topTyposCorrected: TypoEntry[];
          fallbackQueries: FallbackQueryEntry[];
          fallbackConfig: { kitIds: string[]; productIds: string[] };
        }) => {
          if (!active) return;
          setTotalLogged(data.totalLogged ?? 0);
          setTypos(data.topTyposCorrected ?? []);
          setFallbacks(data.fallbackQueries ?? []);
          setFallbackKitIds((data.fallbackConfig?.kitIds ?? []).join(", "));
          setFallbackProductIds((data.fallbackConfig?.productIds ?? []).join(", "));
        }
      )
      .catch(() => {
        if (active) toast("Could not load search health", { type: "error" });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const existingSynTerms = new Set(synonyms.map((s) => s.term.toLowerCase()));

  const handleAddSynonym = async (term: string, target: string) => {
    const synList = target
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (!term.trim() || synList.length === 0) {
      toast("Enter at least one target term", { type: "warning" });
      return;
    }

    const res = await fetch("/api/admin/synonyms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ term: term.trim().toLowerCase(), synonyms: synList }),
    });
    if (!res.ok) {
      toast("Failed to save synonym", { type: "error" });
      return;
    }
    const data = (await res.json()) as {
      synonym: { id: string; term: string; synonyms: string[] };
    };
    onSynonymAdded(data.synonym);
    toast(`Synonym added: ${data.synonym.term} → ${data.synonym.synonyms.join(", ")}`, {
      type: "success",
    });
  };

  const handleSaveFallbackConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingFallback(true);
    try {
      const kitIds = fallbackKitIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const productIds = fallbackProductIds
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          key: "search_fallback",
          value: { kitIds, productIds },
        }),
      });
      if (!res.ok) throw new Error("Save failed");
      toast("Fallback kits & products saved and search index refreshed", { type: "success" });
    } catch {
      toast("Could not save fallback settings", { type: "error" });
    } finally {
      setSavingFallback(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-semibold flex items-center gap-2">
            <Activity className="h-5 w-5 text-primary" />
            Search Health ({totalLogged} recent queries)
          </h2>
          <p className="text-xs text-muted">
            Monitor typo corrections, Step 3/4 fallbacks, and teach the search engine with one-click synonyms.
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => void loadHealth()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Typos Corrected (Step 1 &amp; Step 2)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {typos.length === 0 ? (
              <p className="text-muted">No typo corrections logged yet.</p>
            ) : (
              typos.map((t) => {
                const alreadyAdded = existingSynTerms.has(t.query);
                return (
                  <div
                    key={`${t.query}-${t.correctedQuery}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-bg p-3"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-text">{t.query}</span>
                        <span className="text-muted">&rarr;</span>
                        <span className="font-semibold text-primary">{t.correctedQuery}</span>
                        <Badge variant="muted">Step {t.stepUsed}</Badge>
                      </div>
                      <p className="text-[11px] text-muted">
                        {t.count}x &middot; avg {t.avgResults} results
                        {t.clickedItem ? ` · clicked "${t.clickedItem}"` : ""}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={alreadyAdded ? "ghost" : "outline"}
                      disabled={alreadyAdded}
                      onClick={() => void handleAddSynonym(t.query, t.correctedQuery)}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {alreadyAdded ? "Added" : "Add as synonym"}
                    </Button>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Queries Falling to Step 3 or Step 4</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {fallbacks.length === 0 ? (
              <p className="text-muted">No Step 3 or Step 4 fallbacks logged yet.</p>
            ) : (
              fallbacks.map((f) => {
                const alreadyAdded = existingSynTerms.has(f.query);
                const targetVal = customTargets[f.query] ?? "";
                return (
                  <div
                    key={`${f.query}-${f.stepUsed}`}
                    className="space-y-2 rounded-xl border border-border bg-bg p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-semibold text-text">{f.query}</span>
                        <Badge variant={f.stepUsed === 4 ? "accent" : "muted"}>
                          Step {f.stepUsed}
                        </Badge>
                      </div>
                      <span className="text-muted">{f.count}x</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Input
                        value={targetVal}
                        onChange={(e) =>
                          setCustomTargets((prev) => ({ ...prev, [f.query]: e.target.value }))
                        }
                        placeholder="Target term (e.g. ultrasonic sensor)"
                        className="h-8 text-xs"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={alreadyAdded || !targetVal.trim()}
                        onClick={() => void handleAddSynonym(f.query, targetVal)}
                      >
                        <Plus className="h-3.5 w-3.5" />
                        {alreadyAdded ? "Added" : "Add as synonym"}
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" />
            Fallback kits and products (Step 4 Last Resort)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveFallbackConfig} className="grid gap-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text">
                Curated Fallback Kit Slugs or IDs (comma-separated)
              </label>
              <Input
                value={fallbackKitIds}
                onChange={(e) => setFallbackKitIds(e.target.value)}
                placeholder="e.g. arduino-beginner-kit, esp32-iot-starter-kit"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-text">
                Curated Fallback Product Slugs or IDs (comma-separated)
              </label>
              <Input
                value={fallbackProductIds}
                onChange={(e) => setFallbackProductIds(e.target.value)}
                placeholder="e.g. arduino-uno-r3, hc-sr04-ultrasonic"
              />
            </div>
            <div className="md:col-span-2">
              <Button type="submit" size="sm" disabled={savingFallback}>
                <Save className="h-3.5 w-3.5" />
                Save Fallback Kits &amp; Products
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
