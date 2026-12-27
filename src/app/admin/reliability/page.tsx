import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getReviewBoardMetrics } from "@/lib/review-board/trace-store";
import { Card } from "@/components/ui/card";

async function AdminReliabilityContent() {
  await connection();
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || profile?.role !== "admin") {
    redirect("/");
  }

  const metrics = await getReviewBoardMetrics(200);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6" data-testid="admin-reliability-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Reliability &amp; Fallbacks</h1>
          <p className="text-sm text-muted">
            Measured outcomes, auto-fixes, latency, and blocked runs across Ask IU and PDF guides.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/blueprints"
            className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-primary"
          >
            Blueprints
          </Link>
          <Link
            href="/admin/review-board"
            className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-primary"
          >
            Review Board
          </Link>
          <Link
            href="/admin"
            className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-primary"
          >
            Back to Admin
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Recorded Runs</p>
          <p className="font-heading text-2xl font-bold text-text">{metrics.totalRuns}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Passed Cleanly</p>
          <p className="font-heading text-2xl font-bold text-success">{metrics.byOutcome.passed ?? 0}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Fixed Before Release</p>
          <p className="font-heading text-2xl font-bold text-ai">{metrics.byOutcome.fixed ?? 0}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Blocked (Safety/Wiring)</p>
          <p className="font-heading text-2xl font-bold text-danger">{metrics.byOutcome.blocked ?? 0}</p>
        </Card>
      </div>

      <Card className="p-4 space-y-2 text-xs text-muted">
        <h2 className="font-heading text-base font-semibold text-text">PDF Fallback Tiers</h2>
        <p>
          Every PDF guide request runs <strong>Tier A</strong> (full guide with diagrams) &rarr;{" "}
          <strong>Tier B</strong> (guide with wiring table fallback) &rarr;{" "}
          <strong>Tier C</strong> (simplified pure <code>pdf-lib</code> PDF) &rarr;{" "}
          <strong>Tier D</strong> (Markdown file). Only real measured counts appear above.
        </p>
      </Card>
    </div>
  );
}

export default function AdminReliabilityPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted">Loading reliability metrics...</div>}>
      <AdminReliabilityContent />
    </Suspense>
  );
}
