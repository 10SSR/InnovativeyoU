"use client";

import { useCallback, useEffect, useState } from "react";
import { ShieldAlert, RefreshCw } from "lucide-react";
import { toast } from "@/components/ui/toast";
import type { CommunityReport } from "@/types/community";

export function AdminReportsClient() {
  const [statusFilter, setStatusFilter] = useState<"open" | "actioned" | "dismissed" | "all">("open");
  const [reports, setReports] = useState<CommunityReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/admin/community/reports?status=${statusFilter}`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      setReports(data.reports ?? []);
    } catch {
      setError("Could not load moderation queue.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void load();
    }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  const takeAction = async (
    reportId: string,
    action: "hide" | "remove" | "warn" | "suspend" | "dismiss"
  ) => {
    setBusyId(reportId);
    try {
      const res = await fetch("/api/admin/community/reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reportId, action }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast(data.error || "Action failed.", { type: "error" });
        return;
      }
      toast(`Report marked ${data.status} (${action}).`, { type: "success" });
      await load();
    } catch {
      toast("Network error.", { type: "error" });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(["open", "actioned", "dismissed", "all"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`min-h-[40px] rounded-full border px-4 text-xs font-semibold capitalize ${
                statusFilter === s
                  ? "border-primary bg-primary text-primary-fg"
                  : "border-border bg-surface text-text hover:bg-surface-2"
              }`}
              data-testid={`community-admin-filter-${s}`}
            >
              {s}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-xs font-medium text-text hover:bg-surface-2"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {loading && <div className="h-48 animate-pulse rounded-2xl border border-border bg-surface" />}

      {!loading && error && (
        <div className="rounded-2xl border border-border bg-surface p-8 text-center text-sm text-danger">
          {error}
        </div>
      )}

      {!loading && !error && reports.length === 0 && (
        <div
          className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface p-10 text-center"
          data-testid="community-admin-reports-empty"
        >
          <ShieldAlert className="h-9 w-9 text-muted" />
          <p className="font-heading text-base font-bold text-text">Queue is clear</p>
          <p className="text-sm text-muted">No {statusFilter} reports right now.</p>
        </div>
      )}

      {!loading && !error && reports.length > 0 && (
        <div className="space-y-3" data-testid="community-admin-reports-list">
          {reports.map((report) => {
            const busy = busyId === report.id;
            return (
              <article
                key={report.id}
                className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5"
                data-testid={`community-admin-report-${report.id}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="rounded-full bg-surface-2 px-2.5 py-0.5 font-semibold text-text">
                    {report.reason}
                  </span>
                  <span className="font-mono text-muted">{report.targetPath}</span>
                  <span className="ml-auto text-muted">
                    {new Date(report.createdAt).toLocaleString("en-IN")}
                  </span>
                </div>

                {report.targetPreview && (
                  <div className="rounded-xl border border-border bg-surface-2/60 p-3 text-xs text-text">
                    <p className="font-medium">
                      {report.targetPreview.title ||
                        report.targetPreview.caption ||
                        report.targetPreview.text ||
                        report.targetPreview.username ||
                        "(No text preview)"}
                    </p>
                    {report.targetPreview.status && (
                      <p className="mt-1 text-muted">Current status: {report.targetPreview.status}</p>
                    )}
                  </div>
                )}

                {report.note && (
                  <p className="text-xs text-muted">
                    <strong className="text-text">Reporter note:</strong> {report.note}
                  </p>
                )}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => takeAction(report.id, "hide")}
                    className="min-h-[38px] rounded-full border border-border bg-surface-2 px-3.5 text-xs font-medium text-text hover:bg-bg disabled:opacity-50"
                  >
                    Hide
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => takeAction(report.id, "remove")}
                    className="min-h-[38px] rounded-full border border-danger/40 bg-danger/10 px-3.5 text-xs font-medium text-danger hover:bg-danger/20 disabled:opacity-50"
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => takeAction(report.id, "warn")}
                    className="min-h-[38px] rounded-full border border-warning/40 bg-warning/10 px-3.5 text-xs font-medium text-warning disabled:opacity-50"
                  >
                    Warn user
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => takeAction(report.id, "suspend")}
                    className="min-h-[38px] rounded-full border border-danger bg-danger px-3.5 text-xs font-semibold text-white disabled:opacity-50"
                  >
                    Suspend user
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => takeAction(report.id, "dismiss")}
                    className="ml-auto min-h-[38px] rounded-full border border-border px-3.5 text-xs font-medium text-muted hover:text-text disabled:opacity-50"
                  >
                    Dismiss
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
