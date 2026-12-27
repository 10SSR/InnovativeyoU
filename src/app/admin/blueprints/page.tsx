import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { BLUEPRINT_LIBRARY } from "@/lib/quality/blueprints";
import { Card } from "@/components/ui/card";

async function AdminBlueprintsContent() {
  await connection();
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user || profile?.role !== "admin") {
    redirect("/");
  }

  const verifiedCount = BLUEPRINT_LIBRARY.filter((b) => b.status === "verified").length;
  const draftCount = BLUEPRINT_LIBRARY.filter((b) => b.status === "draft").length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6" data-testid="admin-blueprints-page">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold text-text">Project Blueprints</h1>
          <p className="text-sm text-muted">
            Review checklists and status for reusable hardware blueprints. Only human-verified blueprints carry the &ldquo;Verified blueprint&rdquo; badge.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/reliability"
            className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-primary"
          >
            Reliability
          </Link>
          <Link
            href="/admin"
            className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-primary"
          >
            Back to Admin
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Total Blueprints</p>
          <p className="font-heading text-2xl font-bold text-text">{BLUEPRINT_LIBRARY.length}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Draft Designs</p>
          <p className="font-heading text-2xl font-bold text-warning">{draftCount}</p>
        </Card>
        <Card className="p-4 space-y-1">
          <p className="text-xs text-muted">Verified by Admin</p>
          <p className="font-heading text-2xl font-bold text-success">{verifiedCount}</p>
        </Card>
      </div>

      <div className="space-y-4">
        {BLUEPRINT_LIBRARY.map((bp) => (
          <Card key={bp.id} className="p-5 space-y-3" data-testid={`blueprint-card-${bp.id}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-heading text-lg font-semibold text-text">{bp.title}</h2>
                <p className="text-xs text-muted">
                  ID: <code>{bp.id}</code> &middot; {bp.difficulty} &middot; {bp.estimatedTime} &middot; {bp.parts.length} parts &middot; {bp.wiringTable.length} wires
                </p>
              </div>
              <span
                className={
                  bp.status === "verified"
                    ? "rounded-full border border-success/40 bg-success/10 px-2.5 py-0.5 text-[11px] font-semibold text-success"
                    : "rounded-full border border-warning/40 bg-warning/10 px-2.5 py-0.5 text-[11px] font-semibold text-warning"
                }
              >
                {bp.status === "verified" ? "Verified blueprint" : "Draft design"}
              </span>
            </div>

            <div className="grid gap-3 md:grid-cols-2 text-xs text-muted">
              <div>
                <p className="font-semibold text-text mb-1">Review Checklist</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {bp.reviewChecklist.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="font-semibold text-text mb-1">Safety Cautions ({bp.cautions.length})</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {bp.cautions.map((c, idx) => (
                    <li key={idx}>{c}</li>
                  ))}
                </ul>
              </div>
            </div>

            <p className="text-[11px] text-muted">
              Reviewed by: {bp.reviewedBy ?? "Pending human bench verification"}
              {bp.reviewedAt ? ` on ${bp.reviewedAt}` : ""}
            </p>
          </Card>
        ))}
      </div>
    </div>
  );
}

export default function AdminBlueprintsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted">Loading blueprints...</div>}>
      <AdminBlueprintsContent />
    </Suspense>
  );
}
