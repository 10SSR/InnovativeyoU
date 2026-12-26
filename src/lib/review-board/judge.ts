import type {
  DeterministicReport,
  JudgeDecision,
  ReviewerReport,
  RiskTier,
} from "./types";

export interface JudgeInput {
  tier: RiskTier;
  detReport: DeterministicReport;
  reviewerReports: ReviewerReport[];
  repairRound: number;
  maxRepairRounds: number;
  fixesApplied?: string[];
}

/**
 * Deterministic Judge: merges automated check results and AI reviewer reports.
 * INVARIANT: An AI reviewer's "ok" can NEVER override a deterministic `fail`.
 */
export function runJudge(input: JudgeInput): JudgeDecision {
  const { detReport, reviewerReports, repairRound, maxRepairRounds } = input;
  const failedChecks = detReport.checks.filter((c) => c.status === "fail");
  const warnedChecks = detReport.checks.filter((c) => c.status === "warn");

  const nonFixableFails = failedChecks.filter((c) => c.autoFixable === false);
  const fixableFails = failedChecks.filter((c) => c.autoFixable !== false);

  const highIssues = reviewerReports.flatMap((r) =>
    r.issues
      .filter((i) => i.severity === "high")
      .map((i) => `[${r.reviewer}] ${i.description}`)
  );
  const mediumIssues = reviewerReports.flatMap((r) =>
    r.issues
      .filter((i) => i.severity === "medium")
      .map((i) => `[${r.reviewer}] ${i.description}`)
  );
  const lowIssues = reviewerReports.flatMap((r) =>
    r.issues
      .filter((i) => i.severity === "low")
      .map((i) => `[${r.reviewer}] ${i.description}`)
  );

  const warnings = [
    ...warnedChecks.map((w) => `${w.label}: ${w.explanation}`),
    ...lowIssues,
  ];

  // Hard non-fixable deterministic failure -> immediate BLOCK
  if (nonFixableFails.length > 0) {
    return {
      verdict: "BLOCK",
      summary: nonFixableFails[0]!.explanation,
      blockingIssues: nonFixableFails.map((f) => `${f.label}: ${f.explanation}`),
      warnings,
      fixesApplied: input.fixesApplied,
    };
  }

  const canRepair = repairRound < maxRepairRounds;

  // Deterministic fail or high reviewer issue -> FIX if rounds left, else BLOCK
  if (fixableFails.length > 0 || highIssues.length > 0) {
    const blockingIssues = [
      ...fixableFails.map((f) => `${f.label}: ${f.explanation}${f.fixHint ? ` (Fix: ${f.fixHint})` : ""}`),
      ...highIssues,
    ];
    if (canRepair) {
      return {
        verdict: "FIX",
        summary: `Repairing ${blockingIssues.length} issue(s) found during Review Board checks.`,
        blockingIssues,
        warnings,
        fixesApplied: input.fixesApplied,
      };
    }
    return {
      verdict: "BLOCK",
      summary: "I couldn't produce a consistent answer that passes all automated checks for this request.",
      blockingIssues,
      warnings,
      fixesApplied: input.fixesApplied,
    };
  }

  // Medium reviewer issues trigger FIX if repair rounds remain (for Tier 3 or first round of Tier 2)
  if (mediumIssues.length > 0 && canRepair && (input.tier === 3 || repairRound === 0)) {
    return {
      verdict: "FIX",
      summary: `Refining ${mediumIssues.length} review suggestion(s) before releasing.`,
      blockingIssues: mediumIssues,
      warnings,
      fixesApplied: input.fixesApplied,
    };
  }

  // Otherwise PASS (warn & low items appear as notes)
  const extraWarnings = [...warnings, ...mediumIssues];
  const passedLabels = detReport.checks
    .filter((c) => c.status === "pass")
    .map((c) => c.label);

  return {
    verdict: "PASS",
    summary:
      passedLabels.length > 0
        ? `Checked: ${passedLabels.slice(0, 5).join(", ")}.`
        : "Automatic checks completed.",
    blockingIssues: [],
    warnings: extraWarnings,
    fixesApplied: input.fixesApplied,
  };
}
