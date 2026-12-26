import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { PipelineTrace } from "./types";

/**
 * Persists a server-only pipeline trace to Firestore `review_board_traces`.
 * Non-blocking: never fails the user request if logging fails.
 */
export async function recordPipelineTrace(trace: PipelineTrace): Promise<void> {
  if (!isFirebaseAdminConfigured()) return;
  try {
    const db = getAdminDb();
    await db
      .collection("review_board_traces")
      .doc(trace.traceId)
      .set({
        ...trace,
        // Keep prompt preview truncated and avoid storing full personal transcripts
        promptPreview: trace.promptPreview.slice(0, 160),
      });
  } catch (err) {
    console.error(
      "Review Board trace write failed:",
      err instanceof Error ? err.message : "unknown"
    );
  }
}

export interface ReviewBoardMetricsSummary {
  totalRuns: number;
  byTier: Record<string, number>;
  byOutcome: Record<string, number>;
  topFailedChecks: Array<{ id: string; count: number }>;
  repairRate: number;
  avgDurationMsByTier: Record<string, number>;
  avgTokensByTier: Record<string, number>;
  recentBlocked: Array<{
    traceId: string;
    createdAt: string;
    tier: number;
    outcome: string;
    promptPreview: string;
    blockingIssues: string[];
    repairRounds: number;
    totalDurationMs: number;
  }>;
}

export async function getReviewBoardMetrics(limit = 200): Promise<ReviewBoardMetricsSummary> {
  const empty: ReviewBoardMetricsSummary = {
    totalRuns: 0,
    byTier: {},
    byOutcome: {},
    topFailedChecks: [],
    repairRate: 0,
    avgDurationMsByTier: {},
    avgTokensByTier: {},
    recentBlocked: [],
  };
  if (!isFirebaseAdminConfigured()) return empty;

  try {
    const db = getAdminDb();
    const snap = await db
      .collection("review_board_traces")
      .orderBy("createdAt", "desc")
      .limit(limit)
      .get();

    if (snap.empty) return empty;

    const byTier: Record<string, number> = {};
    const byOutcome: Record<string, number> = {};
    const failCounts = new Map<string, number>();
    const durSums: Record<string, number> = {};
    const tokSums: Record<string, number> = {};
    let repairedCount = 0;
    const recentBlocked: ReviewBoardMetricsSummary["recentBlocked"] = [];

    for (const doc of snap.docs) {
      const t = doc.data() as PipelineTrace;
      const tierKey = `Tier ${t.tier}`;
      byTier[tierKey] = (byTier[tierKey] ?? 0) + 1;
      byOutcome[t.outcome] = (byOutcome[t.outcome] ?? 0) + 1;
      durSums[tierKey] = (durSums[tierKey] ?? 0) + Number(t.totalDurationMs ?? 0);
      tokSums[tierKey] =
        (tokSums[tierKey] ?? 0) + Number(t.totalTokensIn ?? 0) + Number(t.totalTokensOut ?? 0);
      if ((t.repairRounds ?? 0) > 0) repairedCount++;

      for (const c of t.deterministicReport?.checks ?? []) {
        if (c.status === "fail") {
          failCounts.set(c.id, (failCounts.get(c.id) ?? 0) + 1);
        }
      }

      if (t.outcome === "blocked" && recentBlocked.length < 20) {
        recentBlocked.push({
          traceId: t.traceId,
          createdAt: t.createdAt,
          tier: t.tier,
          outcome: t.outcome,
          promptPreview: t.promptPreview ?? "",
          blockingIssues: t.judgeDecision?.blockingIssues ?? [],
          repairRounds: t.repairRounds ?? 0,
          totalDurationMs: t.totalDurationMs ?? 0,
        });
      }
    }

    const avgDurationMsByTier: Record<string, number> = {};
    const avgTokensByTier: Record<string, number> = {};
    for (const [k, count] of Object.entries(byTier)) {
      avgDurationMsByTier[k] = Math.round((durSums[k] ?? 0) / count);
      avgTokensByTier[k] = Math.round((tokSums[k] ?? 0) / count);
    }

    const topFailedChecks = Array.from(failCounts.entries())
      .map(([id, count]) => ({ id, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      totalRuns: snap.docs.length,
      byTier,
      byOutcome,
      topFailedChecks,
      repairRate: snap.docs.length > 0 ? repairedCount / snap.docs.length : 0,
      avgDurationMsByTier,
      avgTokensByTier,
      recentBlocked,
    };
  } catch (err) {
    console.error("Failed to load review board metrics:", err instanceof Error ? err.message : "unknown");
    return empty;
  }
}
