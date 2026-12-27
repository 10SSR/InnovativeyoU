export interface RawUsageEntry {
  stage: "planner" | "planner-repair" | "planner-simplify" | "builder" | "reviewer";
  promptTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
  outcome: "ok" | "error" | "rate_limited" | "validation_failed";
  errorCode?: string | null;
}

export interface RawBuildEntry {
  status: "running" | "succeeded" | "partial" | "failed" | "cancelled";
  attemptsCount: number;
  reviewerTriggeredRepair?: boolean;
}

export interface StudioAdminMetrics {
  totalBuilds: number;
  successRate: number | null;
  avgRepairRounds: number | null;
  avgTokensByStage: Record<"planner" | "builder" | "reviewer", number | null>;
  failuresByReason: Record<string, number>;
  reviewerChangedOutcomeRate: number | null;
  sampleNote: string | null;
  tokenPriceStatus: "price not set" | "configured";
  totalTokensLogged: number;
}

/**
 * Pure aggregator returning honest measured numbers ONLY.
 * Never invents costs or rates; reports null / "not enough data" when sample size < 5.
 */
export function computeStudioAdminMetrics(
  builds: RawBuildEntry[],
  usageRows: RawUsageEntry[],
  hasPricesConfigured = false
): StudioAdminMetrics {
  const totalBuilds = builds.length;
  const completedBuilds = builds.filter((b) => b.status !== "running");
  const succeeded = completedBuilds.filter((b) => b.status === "succeeded");

  const smallSample = completedBuilds.length < 5;
  const successRate = smallSample
    ? null
    : Number(((succeeded.length / completedBuilds.length) * 100).toFixed(1));

  const avgRepairRounds = smallSample
    ? null
    : Number(
        (
          completedBuilds.reduce((sum, b) => sum + Math.max(0, b.attemptsCount - 1), 0) /
          completedBuilds.length
        ).toFixed(2)
      );

  const reviewerChangedCount = completedBuilds.filter((b) => b.reviewerTriggeredRepair).length;
  const reviewerChangedOutcomeRate = smallSample
    ? null
    : Number(((reviewerChangedCount / completedBuilds.length) * 100).toFixed(1));

  const stageTotals: Record<"planner" | "planner-repair" | "planner-simplify" | "builder" | "reviewer", { sum: number; count: number }> = {
    planner: { sum: 0, count: 0 },
    "planner-repair": { sum: 0, count: 0 },
    "planner-simplify": { sum: 0, count: 0 },
    builder: { sum: 0, count: 0 },
    reviewer: { sum: 0, count: 0 },
  };
  const failuresByReason: Record<string, number> = {};
  let totalTokensLogged = 0;

  for (const row of usageRows) {
    if (typeof row.totalTokens === "number" && Number.isFinite(row.totalTokens)) {
      stageTotals[row.stage].sum += row.totalTokens;
      stageTotals[row.stage].count += 1;
      totalTokensLogged += row.totalTokens;
    }
    if (row.outcome !== "ok") {
      const reason = row.errorCode || row.outcome;
      failuresByReason[reason] = (failuresByReason[reason] ?? 0) + 1;
    }
  }

  return {
    totalBuilds,
    successRate,
    avgRepairRounds,
    avgTokensByStage: {
      planner: stageTotals.planner.count > 0 ? Math.round(stageTotals.planner.sum / stageTotals.planner.count) : null,
      builder: stageTotals.builder.count > 0 ? Math.round(stageTotals.builder.sum / stageTotals.builder.count) : null,
      reviewer: stageTotals.reviewer.count > 0 ? Math.round(stageTotals.reviewer.sum / stageTotals.reviewer.count) : null,
    },
    failuresByReason,
    reviewerChangedOutcomeRate,
    sampleNote: smallSample ? "not enough data" : null,
    tokenPriceStatus: hasPricesConfigured ? "configured" : "price not set",
    totalTokensLogged,
  };
}
