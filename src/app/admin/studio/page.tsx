import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getStudioLimitsConfig } from "@/lib/studio/limits";
import {
  computeStudioAdminMetrics,
  type RawBuildEntry,
  type RawUsageEntry,
} from "@/lib/studio/admin-metrics";
import { AdminStudioClient } from "@/components/studio/admin-studio-client";

async function AdminStudioContent() {
  await connection();
  const admin = await requireAdminUser();
  if (!admin) {
    redirect("/");
  }

  const limits = await getStudioLimitsConfig();
  const hasPrices = Object.values(limits.tokenPricesPerMillion).some(
    (v) => typeof v === "number" && v > 0
  );

  let usageRows: RawUsageEntry[] = [];
  const builds: RawBuildEntry[] = [];

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    const [usageSnap, projectsSnap] = await Promise.all([
      db.collection("studioUsage").orderBy("createdAt", "desc").limit(500).get(),
      db.collection("studioProjects").limit(50).get(),
    ]);
    usageRows = usageSnap.docs.map((d) => d.data() as RawUsageEntry);
    for (const pDoc of projectsSnap.docs) {
      const bSnap = await pDoc.ref.collection("builds").limit(20).get();
      for (const b of bSnap.docs) {
        const bd = b.data() as {
          status?: RawBuildEntry["status"];
          attempts?: Array<{ reviewerResult?: { issues?: Array<{ severity?: string }> } | null }>;
        };
        const attempts = bd.attempts ?? [];
        builds.push({
          status: bd.status ?? "running",
          attemptsCount: attempts.length,
          reviewerTriggeredRepair: attempts.some((a) =>
            (a.reviewerResult?.issues ?? []).some((i) => i.severity === "high")
          ),
        });
      }
    }
  }

  const metrics = computeStudioAdminMetrics(builds, usageRows, hasPrices);
  return <AdminStudioClient initialLimits={limits} initialMetrics={metrics} />;
}

export default function AdminStudioPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="font-heading text-3xl font-bold">3D Concept Studio — Admin</h1>
        <p className="text-sm text-muted">
          Measured usage, repair loop outcomes, and configurable safety limits. No estimated costs shown until prices are set.
        </p>
      </div>
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <AdminStudioContent />
      </Suspense>
    </div>
  );
}
