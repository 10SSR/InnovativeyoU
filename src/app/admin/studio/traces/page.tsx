import { Suspense } from "react";
import { connection } from "next/server";
import Link from "next/link";
import { requireAdminUser } from "@/lib/security/auth";
import {
  findPlannerTraceByRef,
  getRecentPlannerTraces,
} from "@/lib/studio/planner-traces";

async function TraceLookupContent({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  await connection();
  const admin = await requireAdminUser();
  if (!admin) {
    return (
      <div className="mx-auto max-w-2xl p-8 text-sm">
        <h1 className="text-xl font-bold mb-2">Admin access required</h1>
        <p className="text-muted">Sign in with an admin account to view Concept Studio traces.</p>
      </div>
    );
  }

  const sp = await searchParams;
  const refQuery = sp.ref?.trim() ?? "";
  const matched = refQuery ? await findPlannerTraceByRef(refQuery) : null;
  const recent = getRecentPlannerTraces(20);

  return (
    <div className="mx-auto max-w-5xl space-y-6 p-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold">Studio Trace Lookup</h1>
          <p className="text-xs text-muted">
            Inspect server-side Concept Studio planner traces by reference ID.
          </p>
        </div>
        <Link
          href="/admin/studio"
          className="rounded-full border border-border bg-surface px-4 py-1.5 text-xs hover:bg-muted/10"
        >
          Back to Studio Admin
        </Link>
      </div>

      <form method="GET" className="flex items-center gap-2">
        <input
          type="text"
          name="ref"
          defaultValue={refQuery}
          placeholder="REF-XXXX"
          className="w-full max-w-sm rounded-full border border-border bg-surface px-4 py-2 font-mono text-xs"
        />
        <button
          type="submit"
          className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-fg"
        >
          Look up
        </button>
      </form>

      {refQuery && (
        <div className="rounded-2xl border border-border bg-surface p-4 text-xs">
          {matched ? (
            <pre className="max-h-[480px] overflow-auto font-mono text-[11px] whitespace-pre-wrap">
              {JSON.stringify(matched, null, 2)}
            </pre>
          ) : (
            <p className="text-muted">No server trace found for &quot;{refQuery}&quot;.</p>
          )}
        </div>
      )}

      <div className="space-y-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-muted">
          Recent in-memory traces ({recent.length})
        </h2>
        <div className="space-y-2">
          {recent.map((t) => (
            <Link
              key={t.traceId}
              href={`/admin/studio/traces?ref=${encodeURIComponent(t.referenceId)}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs hover:border-primary/60"
            >
              <span className="font-mono font-semibold">{t.referenceId}</span>
              <span className="text-muted truncate max-w-xs">{t.idea}</span>
              <span className="rounded-full border border-border px-2 py-0.5 font-mono text-[10px]">
                {t.finalStep}
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function AdminStudioTracesPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl p-6 h-64 animate-pulse rounded-2xl bg-surface" />}>
      <TraceLookupContent searchParams={searchParams} />
    </Suspense>
  );
}
