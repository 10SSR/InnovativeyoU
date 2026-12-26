import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getReviewBoardMetrics } from "@/lib/review-board/trace-store";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

async function AdminReviewBoardContent() {
  await connection();
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || profile?.role !== "admin") {
    redirect("/");
  }

  const metrics = await getReviewBoardMetrics(200);
  const lowSample = metrics.totalRuns < 10;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6" data-testid="admin-review-board-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Review Board</h1>
          <p className="text-sm text-muted">
            Measured pipeline traces, repair rates, latency, token use, and blocked runs.
          </p>
        </div>
        <Link
          href="/admin"
          className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-primary"
        >
          Back to Admin
        </Link>
      </div>

      {lowSample && (
        <div
          data-testid="review-board-low-sample"
          className="rounded-xl border border-warning/30 bg-warning/10 p-3 text-xs text-text"
        >
          Not enough data yet ({metrics.totalRuns} recorded run{metrics.totalRuns === 1 ? "" : "s"}). Metrics below reflect only real recorded traces — no estimates or invented numbers.
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Recorded Runs</p>
          <p className="font-heading text-2xl font-bold text-text" data-testid="rb-total-runs">
            {metrics.totalRuns}
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Repair Rate</p>
          <p className="font-heading text-2xl font-bold text-text" data-testid="rb-repair-rate">
            {metrics.totalRuns > 0 ? `${(metrics.repairRate * 100).toFixed(1)}%` : "—"}
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Blocked Runs</p>
          <p className="font-heading text-2xl font-bold text-danger" data-testid="rb-blocked-count">
            {metrics.byOutcome.blocked ?? 0}
          </p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Fixed Before Release</p>
          <p className="font-heading text-2xl font-bold text-ai" data-testid="rb-fixed-count">
            {metrics.byOutcome.fixed ?? 0}
          </p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-4 space-y-3">
          <h2 className="font-heading text-base font-semibold text-text">Runs, Latency &amp; Tokens by Tier</h2>
          {Object.keys(metrics.byTier).length === 0 ? (
            <p className="text-xs text-muted">No recorded runs yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="py-1.5">Tier</th>
                  <th className="py-1.5">Runs</th>
                  <th className="py-1.5">Avg Latency</th>
                  <th className="py-1.5">Avg Tokens</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(metrics.byTier).map(([tier, count]) => (
                  <tr key={tier} className="border-b border-border/50">
                    <td className="py-1.5 font-medium">{tier}</td>
                    <td className="py-1.5">{count}</td>
                    <td className="py-1.5">{metrics.avgDurationMsByTier[tier] ?? 0} ms</td>
                    <td className="py-1.5">{metrics.avgTokensByTier[tier] ?? 0}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>

        <Card className="p-4 space-y-3">
          <h2 className="font-heading text-base font-semibold text-text">Most Frequent Failed Checks</h2>
          {metrics.topFailedChecks.length === 0 ? (
            <p className="text-xs text-muted">No failed checks recorded yet.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {metrics.topFailedChecks.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-border bg-surface-2 px-3 py-1.5"
                >
                  <code className="text-text">{item.id}</code>
                  <Badge variant="danger">{item.count}</Badge>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card className="p-4 space-y-3">
        <h2 className="font-heading text-base font-semibold text-text">Recent Blocked Runs</h2>
        {metrics.recentBlocked.length === 0 ? (
          <p className="text-xs text-muted">No blocked runs recorded.</p>
        ) : (
          <div className="space-y-2">
            {metrics.recentBlocked.map((b) => (
              <div
                key={b.traceId}
                className="rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-text">
                    Tier {b.tier} &bull; {b.traceId}
                  </span>
                  <span className="text-muted">
                    {new Date(b.createdAt).toLocaleString("en-IN")} &bull; {b.totalDurationMs} ms &bull; {b.repairRounds} repair round(s)
                  </span>
                </div>
                <p className="text-muted">{b.promptPreview}</p>
                {b.blockingIssues.length > 0 && (
                  <ul className="list-disc pl-4 text-danger space-y-0.5">
                    {b.blockingIssues.slice(0, 4).map((iss, i) => (
                      <li key={i}>{iss}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export default function AdminReviewBoardPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted">
          Loading Review Board…
        </div>
      }
    >
      <AdminReviewBoardContent />
    </Suspense>
  );
}
