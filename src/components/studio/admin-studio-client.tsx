"use client";

import { useState } from "react";
import type { StudioAdminMetrics } from "@/lib/studio/admin-metrics";
import type { StudioLimitsConfig } from "@/lib/studio/limits";
import { toast } from "@/components/ui/toast";

interface AdminStudioClientProps {
  initialLimits: StudioLimitsConfig;
  initialMetrics: StudioAdminMetrics;
}

export function AdminStudioClient({
  initialLimits,
  initialMetrics,
}: AdminStudioClientProps) {
  const [limits, setLimits] = useState<StudioLimitsConfig>(initialLimits);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/studio", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(limits),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Save failed");
      setLimits(data.limits);
      toast("Studio limits updated", { type: "success" });
    } catch (err) {
      toast("Could not save limits", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="admin-studio-dashboard">
      {/* Honest metrics cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Total builds</div>
          <div className="mt-1 text-2xl font-bold font-mono">{initialMetrics.totalBuilds}</div>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Success rate</div>
          <div className="mt-1 text-2xl font-bold font-mono">
            {initialMetrics.successRate !== null ? `${initialMetrics.successRate}%` : "not enough data"}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Avg repair rounds</div>
          <div className="mt-1 text-2xl font-bold font-mono">
            {initialMetrics.avgRepairRounds !== null ? initialMetrics.avgRepairRounds : "not enough data"}
          </div>
        </div>
        <div className="rounded-2xl border border-border bg-surface p-4">
          <div className="text-xs text-muted">Reviewer changed outcome</div>
          <div className="mt-1 text-2xl font-bold font-mono">
            {initialMetrics.reviewerChangedOutcomeRate !== null
              ? `${initialMetrics.reviewerChangedOutcomeRate}%`
              : "not enough data"}
          </div>
        </div>
      </div>

      {/* Tokens by stage */}
      <div className="rounded-2xl border border-border bg-surface p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">Measured token usage</h2>
          <span className="rounded-full border border-border px-2.5 py-0.5 text-[11px] text-muted">
            Cost: {initialMetrics.tokenPriceStatus}
          </span>
        </div>
        <div className="grid gap-3 sm:grid-cols-4 text-xs">
          <div>
            <div className="text-muted">Total logged tokens</div>
            <div className="font-mono font-semibold text-base">{initialMetrics.totalTokensLogged}</div>
          </div>
          <div>
            <div className="text-muted">Avg planner tokens</div>
            <div className="font-mono font-semibold text-base">
              {initialMetrics.avgTokensByStage.planner ?? "not enough data"}
            </div>
          </div>
          <div>
            <div className="text-muted">Avg builder tokens</div>
            <div className="font-mono font-semibold text-base">
              {initialMetrics.avgTokensByStage.builder ?? "not enough data"}
            </div>
          </div>
          <div>
            <div className="text-muted">Avg reviewer tokens</div>
            <div className="font-mono font-semibold text-base">
              {initialMetrics.avgTokensByStage.reviewer ?? "not enough data"}
            </div>
          </div>
        </div>
      </div>

      {/* Failures by reason */}
      <div className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="mb-2 text-sm font-semibold">Failures by reason</h2>
        {Object.keys(initialMetrics.failuresByReason).length === 0 ? (
          <p className="text-xs text-muted">No failures recorded yet.</p>
        ) : (
          <ul className="space-y-1 text-xs font-mono">
            {Object.entries(initialMetrics.failuresByReason).map(([reason, count]) => (
              <li key={reason} className="flex justify-between border-b border-border py-1">
                <span>{reason}</span>
                <span>{count}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Editable limits form */}
      <form onSubmit={handleSave} className="rounded-2xl border border-border bg-surface p-5 space-y-4">
        <h2 className="text-sm font-semibold">Limits &amp; Reviewer Config</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 text-xs">
          <label className="space-y-1">
            <span className="text-muted">Free plans / user / day</span>
            <input
              type="number"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
              value={limits.freeGenerationsPerUserPerDay}
              onChange={(e) =>
                setLimits({ ...limits, freeGenerationsPerUserPerDay: Number(e.target.value) })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Max builds / hour</span>
            <input
              type="number"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
              value={limits.maxBuildsPerHour}
              onChange={(e) => setLimits({ ...limits, maxBuildsPerHour: Number(e.target.value) })}
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Max revisions / project / day</span>
            <input
              type="number"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
              value={limits.maxRevisionsPerProjectPerDay}
              onChange={(e) =>
                setLimits({ ...limits, maxRevisionsPerProjectPerDay: Number(e.target.value) })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Max concurrent builds / user</span>
            <input
              type="number"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
              value={limits.maxConcurrentBuildsPerUser}
              onChange={(e) =>
                setLimits({ ...limits, maxConcurrentBuildsPerUser: Number(e.target.value) })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Guest plans / IP / day</span>
            <input
              type="number"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
              value={limits.guestPlansPerIpPerDay}
              onChange={(e) =>
                setLimits({ ...limits, guestPlansPerIpPerDay: Number(e.target.value) })
              }
            />
          </label>
          <label className="space-y-1">
            <span className="text-muted">Global daily token cap</span>
            <input
              type="number"
              className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono"
              value={limits.globalDailyTokenCap}
              onChange={(e) =>
                setLimits({ ...limits, globalDailyTokenCap: Number(e.target.value) })
              }
            />
          </label>
        </div>

        <label className="inline-flex items-center gap-2 text-xs">
          <input
            type="checkbox"
            checked={limits.reviewerEnabled}
            onChange={(e) => setLimits({ ...limits, reviewerEnabled: e.target.checked })}
          />
          <span>Enable Reviewer AI comparison step</span>
        </label>

        <div>
          <button
            type="submit"
            data-testid="admin-studio-save-limits"
            disabled={saving}
            className="rounded-full bg-primary px-5 py-2 text-xs font-semibold text-primary-fg hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Saving…" : "Save Studio limits"}
          </button>
        </div>
      </form>
    </div>
  );
}
