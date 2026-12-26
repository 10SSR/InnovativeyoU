import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  DEFAULT_STUDIO_LIMITS,
  getStudioLimitsConfig,
  type StudioLimitsConfig,
} from "@/lib/studio/limits";
import {
  computeStudioAdminMetrics,
  type RawBuildEntry,
  type RawUsageEntry,
} from "@/lib/studio/admin-metrics";

const updateLimitsSchema = z.object({
  freeGenerationsPerUserPerDay: z.number().int().min(0).max(10000).optional(),
  maxBuildsPerHour: z.number().int().min(0).max(1000).optional(),
  maxRevisionsPerProjectPerDay: z.number().int().min(0).max(1000).optional(),
  maxConcurrentBuildsPerUser: z.number().int().min(1).max(20).optional(),
  guestPlansPerIpPerDay: z.number().int().min(0).max(1000).optional(),
  globalDailyTokenCap: z.number().int().min(0).max(1_000_000_000).optional(),
  creditsPerBuild: z.number().int().min(0).max(100).optional(),
  reviewerEnabled: z.boolean().optional(),
  tokenPricesPerMillion: z
    .object({
      plannerInput: z.number().min(0).nullable().optional(),
      plannerOutput: z.number().min(0).nullable().optional(),
      builderInput: z.number().min(0).nullable().optional(),
      builderOutput: z.number().min(0).nullable().optional(),
      reviewerInput: z.number().min(0).nullable().optional(),
      reviewerOutput: z.number().min(0).nullable().optional(),
      currency: z.string().min(1).max(8).optional(),
    })
    .optional(),
});

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const limits = await getStudioLimitsConfig();
  const hasPrices = Object.values(limits.tokenPricesPerMillion).some(
    (v) => typeof v === "number" && v > 0
  );

  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({
      limits,
      metrics: computeStudioAdminMetrics([], [], hasPrices),
      usageRows: [],
    });
  }

  const db = getAdminDb();
  const [usageSnap, projectsSnap] = await Promise.all([
    db.collection("studioUsage").orderBy("createdAt", "desc").limit(500).get(),
    db.collection("studioProjects").limit(100).get(),
  ]);

  const usageRows = usageSnap.docs.map((d) => d.data() as RawUsageEntry);
  const builds: RawBuildEntry[] = [];
  for (const pDoc of projectsSnap.docs.slice(0, 50)) {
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

  const metrics = computeStudioAdminMetrics(builds, usageRows, hasPrices);
  return NextResponse.json({ limits, metrics, recentUsageCount: usageRows.length });
}

export async function PATCH(request: Request) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Admin access required" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const parsed = updateLimitsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid limits configuration" }, { status: 400 });
  }

  const current = await getStudioLimitsConfig();
  const next: StudioLimitsConfig = {
    ...DEFAULT_STUDIO_LIMITS,
    ...current,
    ...parsed.data,
    tokenPricesPerMillion: {
      ...DEFAULT_STUDIO_LIMITS.tokenPricesPerMillion,
      ...current.tokenPricesPerMillion,
      ...(parsed.data.tokenPricesPerMillion ?? {}),
    },
  };

  await getAdminDb().collection("studioConfig").doc("limits").set(next);
  return NextResponse.json({ ok: true, limits: next });
}
