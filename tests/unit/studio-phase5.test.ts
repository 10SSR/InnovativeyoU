import { describe, expect, it } from "vitest";
import { computeStudioAdminMetrics } from "@/lib/studio/admin-metrics";

describe("Studio Phase 5: Admin Metrics Honesty & Limits", () => {
  it("reports 'not enough data' and 'price not set' when sample is small and prices are unset", () => {
    const metrics = computeStudioAdminMetrics(
      [
        { status: "succeeded", attemptsCount: 1 },
        { status: "failed", attemptsCount: 3 },
      ],
      [
        { stage: "planner", promptTokens: 400, outputTokens: 200, totalTokens: 600, outcome: "ok" },
        { stage: "builder", promptTokens: 500, outputTokens: 300, totalTokens: 800, outcome: "rate_limited", errorCode: "429" },
      ],
      false
    );

    expect(metrics.totalBuilds).toBe(2);
    expect(metrics.successRate).toBeNull();
    expect(metrics.avgRepairRounds).toBeNull();
    expect(metrics.reviewerChangedOutcomeRate).toBeNull();
    expect(metrics.sampleNote).toBe("not enough data");
    expect(metrics.tokenPriceStatus).toBe("price not set");
    expect(metrics.totalTokensLogged).toBe(1400);
    expect(metrics.avgTokensByStage.planner).toBe(600);
    expect(metrics.avgTokensByStage.builder).toBe(800);
    expect(metrics.avgTokensByStage.reviewer).toBeNull();
    expect(metrics.failuresByReason["429"]).toBe(1);
  });

  it("computes real success rate, repair rounds, and reviewer-changed rate for >= 5 builds", () => {
    const metrics = computeStudioAdminMetrics(
      [
        { status: "succeeded", attemptsCount: 1, reviewerTriggeredRepair: false },
        { status: "succeeded", attemptsCount: 2, reviewerTriggeredRepair: true },
        { status: "succeeded", attemptsCount: 1, reviewerTriggeredRepair: false },
        { status: "succeeded", attemptsCount: 1, reviewerTriggeredRepair: false },
        { status: "failed", attemptsCount: 3, reviewerTriggeredRepair: false },
      ],
      [],
      true
    );

    expect(metrics.sampleNote).toBeNull();
    expect(metrics.successRate).toBe(80);
    expect(metrics.avgRepairRounds).toBe(0.6);
    expect(metrics.reviewerChangedOutcomeRate).toBe(20);
    expect(metrics.tokenPriceStatus).toBe("configured");
  });
});
