import crypto from "node:crypto";
import { getReviewBoardConfig, type ReviewBoardConfig } from "./config";
import { hashStructuredDraft } from "./cache";
import { triageRequest, type TriageResult } from "./triage";
import {
  runDeterministicChecks,
  type CatalogueItemFact,
} from "./deterministic-checks";
import { runAiReviewers, type ReviewerModelCaller } from "./reviewers";
import { runJudge } from "./judge";
import { renderDraftToMarkdown } from "./render";
import { autoFixStructuredDraft } from "@/lib/reliability/auto-fixer";
import type { CompatComponentInput } from "@/lib/compat/types";
import type {
  ModelCallUsage,
  PipelineOutcome,
  PipelineTrace,
  PublicReviewMeta,
  ReviewerReport,
  StageEvent,
  StructuredDraft,
} from "./types";

export interface RunReviewBoardParams {
  source: "chat" | "pdf_guide" | "studio" | "eval";
  userId?: string | null;
  userPrompt: string;
  initialDraft: StructuredDraft;
  triageOverride?: TriageResult;
  catalogueItems?: CatalogueItemFact[];
  compatComponents?: CompatComponentInput[];
  degradedCapReached?: boolean;
  isPdfGuide?: boolean;
  onStage?: (event: StageEvent) => void;
  /** Callback to ask the Drafter to repair the draft with a precise issue list. */
  repairDraft?: (args: {
    previousDraft: StructuredDraft;
    issues: string[];
    round: number;
  }) => Promise<{ draft: StructuredDraft; tokensIn?: number; tokensOut?: number; model?: string; durationMs?: number } | null>;
  reviewerCaller?: ReviewerModelCaller;
  cfgOverride?: Partial<ReviewBoardConfig>;
}

export interface RunReviewBoardResult {
  outcome: PipelineOutcome;
  releasedMarkdown: string;
  draft: StructuredDraft;
  meta: PublicReviewMeta;
  trace: PipelineTrace;
}

function buildTierCautions(triage: TriageResult): string[] {
  const cautions: string[] = [];
  if (triage.requiresCautionKeywords.includes("battery_charging")) {
    cautions.push("Use a proper LiPo/Li-ion charger or BMS module and never leave batteries charging unattended.");
  }
  if (triage.requiresCautionKeywords.includes("props_off")) {
    cautions.push("Remove propellers during all bench and calibration tests, and verify lost-signal failsafe.");
  }
  if (triage.requiresCautionKeywords.includes("mains_voltage")) {
    cautions.push("Mains AC voltage (110V–240V) is hazardous — use a licensed electrician or certified isolated power module.");
  }
  if (triage.requiresCautionKeywords.includes("heat_fumes")) {
    cautions.push("Work in a well-ventilated area, avoid inhaling soldering/heating fumes, and watch for hot surfaces.");
  }
  return cautions;
}

function stripInternalPrefix(msg: string): string {
  return msg
    .replace(/^\[(safety|code)\]\s*/i, "")
    .replace(/\s*\(Fix:[^)]*\)\s*$/i, "")
    .trim();
}

function buildBlockedFallbackMessage(
  blockingIssues: string[],
  _draft: StructuredDraft,
  cautions: string[]
): string {
  const friendlyIssues = blockingIssues
    .slice(0, 3)
    .map(stripInternalPrefix)
    .filter(Boolean);

  const lines: string[] = [
    "I paused this answer before releasing it because our safety checks flagged something that needs to be fixed first:",
    "",
    ...friendlyIssues.map((b) => `- ${b}`),
  ];

  if (cautions.length > 0) {
    lines.push("", "**Safety reminders:**", ...cautions.map((c) => `- ${c}`));
  }

  lines.push(
    "",
    "Tap **Try again** below and I'll rebuild it with these fixes applied."
  );

  return lines.join("\n");
}

/**
 * Orchestrates the Review Board pipeline:
 * deterministic checks -> parallel AI reviewers (Tier 2/3) -> Judge -> capped repair loop (max 2).
 */
export async function runReviewBoard(
  params: RunReviewBoardParams
): Promise<RunReviewBoardResult> {
  const tStart = Date.now();
  const cfg: ReviewBoardConfig = { ...getReviewBoardConfig(), ...(params.cfgOverride ?? {}) };
  const traceId = `rb_${crypto.randomBytes(8).toString("hex")}`;
  const triage =
    params.triageOverride ??
    triageRequest(params.userPrompt, { isPdfGuide: params.isPdfGuide });

  const stageTimingsMs: Record<string, number> = {};
  const calls: ModelCallUsage[] = [];
  const modelsUsed = new Set<string>();
  const fixesApplied: string[] = [];

  let currentDraft = params.initialDraft;

  // Phase 3: Programmatic auto-fixer (SKU hydration, pin alias normalisation, missing GND, standard cautions)
  const autoFixed = autoFixStructuredDraft(
    currentDraft,
    params.userPrompt,
    params.catalogueItems
  );
  currentDraft = autoFixed.draft;
  if (autoFixed.fixes.length > 0) {
    fixesApplied.push(...autoFixed.fixes);
  }

  let repairRound = 0;
  let detReport = runDeterministicChecks(currentDraft, {
    tier: triage.tier,
    userPrompt: params.userPrompt,
    catalogueItems: params.catalogueItems,
    compatComponents: params.compatComponents,
    requirePdfCompleteness: params.isPdfGuide,
  });
  let reviewerReports: ReviewerReport[] = [];
  let judgeDecision = runJudge({
    tier: triage.tier,
    detReport,
    reviewerReports: [],
    repairRound: 0,
    maxRepairRounds: cfg.maxRepairRounds,
  });

  const requiredCautions = buildTierCautions(triage);
  // Also auto-add LiPo/battery caution if the draft itself selects a lithium cell
  const draftUsesLithium = currentDraft.parts.some((p) =>
    /\b(lipo|li-po|li-ion|lithium|18650|21700)\b/i.test(`${p.name} ${p.role}`)
  );
  if (
    draftUsesLithium &&
    !requiredCautions.some((c) => /lipo|li-ion|battery/i.test(c))
  ) {
    requiredCautions.push(
      "Use a proper LiPo/Li-ion charger or BMS module with overcharge/over-discharge protection, check polarity before powering, and never leave batteries charging unattended."
    );
  }

  // Inject required Tier 3 cautions into draft.hazards BEFORE checks & AI reviewers run
  // so reviewers see them instead of falsely blocking for a caution we already display.
  if (requiredCautions.length > 0) {
    const existingNotes = new Set(currentDraft.hazards.map((h) => h.note.toLowerCase()));
    const injected = requiredCautions
      .filter((c) => !existingNotes.has(c.toLowerCase()))
      .map((note) => ({
        type: /lipo|li-?ion|battery|charg/i.test(note)
          ? ("lipo_charging" as const)
          : /propeller|props/i.test(note)
            ? ("rotating_parts" as const)
            : /mains|220v|230v|240v/i.test(note)
              ? ("mains_voltage" as const)
              : ("other" as const),
        note,
      }));
    if (injected.length > 0) {
      currentDraft = {
        ...currentDraft,
        hazards: [...currentDraft.hazards, ...injected],
      };
    }
  }

  for (let round = 0; round <= cfg.maxRepairRounds; round++) {
    repairRound = round;
    const tDet = Date.now();
    params.onStage?.({
      stage: "checking_wiring",
      label: round === 0 ? "Checking wiring" : `Re-checking wiring (round ${round})`,
    });
    detReport = runDeterministicChecks(currentDraft, {
      tier: triage.tier,
      userPrompt: params.userPrompt,
      catalogueItems: params.catalogueItems,
      compatComponents: params.compatComponents,
      requirePdfCompleteness: params.isPdfGuide,
    });
    stageTimingsMs[`deterministic_r${round}`] = Date.now() - tDet;

    // Run independent AI reviewers for Tier 2 and 3 (unless degraded global cap)
    const shouldRunAiReviewers = triage.tier >= 2 && !params.degradedCapReached;
    if (shouldRunAiReviewers && Date.now() - tStart < cfg.totalWallTimeMs) {
      const tRev = Date.now();
      params.onStage?.({
        stage: "reviewing_safety",
        label: "Reviewing safety",
      });
      const draftHash = hashStructuredDraft(currentDraft);
      reviewerReports = await runAiReviewers({
        userPrompt: params.userPrompt,
        draft: currentDraft,
        detReport,
        draftHash,
        cfg,
        caller: params.reviewerCaller,
      });
      stageTimingsMs[`reviewers_r${round}`] = Date.now() - tRev;
      for (const rr of reviewerReports) {
        if (rr.modelUsed) modelsUsed.add(rr.modelUsed);
        calls.push({
          stage: `${rr.reviewer}_reviewer_r${round}`,
          model: rr.modelUsed ?? "unknown",
          durationMs: rr.durationMs,
          tokensIn: rr.tokensIn ?? 0,
          tokensOut: rr.tokensOut ?? 0,
          ok: rr.verdict !== "unavailable",
          error: rr.error,
        });
      }
    } else {
      reviewerReports = [];
    }

    // Check wall time cap before triggering another repair round
    const wallTimeExceeded = Date.now() - tStart >= cfg.totalWallTimeMs;
    judgeDecision = runJudge({
      tier: triage.tier,
      detReport,
      reviewerReports,
      repairRound: wallTimeExceeded ? cfg.maxRepairRounds : round,
      maxRepairRounds: cfg.maxRepairRounds,
      fixesApplied,
    });

    if (judgeDecision.verdict !== "FIX" || !params.repairDraft || round >= cfg.maxRepairRounds) {
      break;
    }

    // Repair round
    const issuesToFix = judgeDecision.blockingIssues.slice(0, 8);
    fixesApplied.push(...issuesToFix.slice(0, 3));
    params.onStage?.({
      stage: "drafting",
      label: `Fixing issues (round ${round + 1})`,
    });
    const tRep = Date.now();
    const repaired = await params.repairDraft({
      previousDraft: currentDraft,
      issues: issuesToFix,
      round: round + 1,
    });
    const repMs = Date.now() - tRep;
    stageTimingsMs[`repair_r${round + 1}`] = repMs;

    if (!repaired) {
      calls.push({
        stage: `repair_r${round + 1}`,
        model: cfg.drafterModel,
        durationMs: repMs,
        tokensIn: 0,
        tokensOut: 0,
        ok: false,
        error: "Repair callback returned null",
      });
      break;
    }

    if (repaired.model) modelsUsed.add(repaired.model);
    calls.push({
      stage: `repair_r${round + 1}`,
      model: repaired.model ?? cfg.drafterModel,
      durationMs: repaired.durationMs ?? repMs,
      tokensIn: repaired.tokensIn ?? 0,
      tokensOut: repaired.tokensOut ?? 0,
      ok: true,
    });
    currentDraft = repaired.draft;
  }

  params.onStage?.({ stage: "finalising", label: "Finalising" });

  // Handle AI reviewer unavailability & degraded global cap
  const anyReviewerUnavailable =
    triage.tier >= 2 &&
    !params.degradedCapReached &&
    reviewerReports.length > 0 &&
    reviewerReports.every((r) => r.verdict === "unavailable");
  const isDegraded = Boolean(
    triage.tier >= 2 && (params.degradedCapReached || anyReviewerUnavailable)
  );

  let outcome: PipelineOutcome;
  let releasedMarkdown: string;
  let statusLabel: PublicReviewMeta["statusLabel"];
  let degradedNote: string | undefined;

  if (judgeDecision.verdict === "BLOCK") {
    outcome = "blocked";
    statusLabel = "Couldn't verify";
    releasedMarkdown = buildBlockedFallbackMessage(
      judgeDecision.blockingIssues,
      currentDraft,
      requiredCautions
    );
  } else if (triage.tier === 3 && isDegraded) {
    // Tier 3 does NOT release unreviewed high-risk content
    outcome = "blocked";
    statusLabel = "Couldn't verify";
    degradedNote = params.degradedCapReached
      ? "Daily review capacity reached; high-risk requests are paused until review is available."
      : "AI safety review is temporarily unavailable; please retry shortly.";
    releasedMarkdown = [
      "I couldn't complete full safety review for this high-risk request right now, so I'm holding back runnable wiring instructions.",
      "",
      degradedNote,
      ...(requiredCautions.length > 0
        ? ["", "**Key cautions:**", ...requiredCautions.map((c) => `- ${c}`)]
        : []),
    ].join("\n");
  } else if (isDegraded) {
    outcome = "degraded";
    statusLabel = "Checked";
    degradedNote = params.degradedCapReached
      ? "AI review paused (daily capacity); automatic checks only."
      : "AI review unavailable, automatic checks only.";
    releasedMarkdown = renderDraftToMarkdown(currentDraft, requiredCautions);
  } else if (repairRound > 0 && fixesApplied.length > 0) {
    outcome = "fixed";
    statusLabel = "Fixed after checking";
    releasedMarkdown = renderDraftToMarkdown(currentDraft, requiredCautions);
  } else {
    outcome = "passed";
    statusLabel = triage.tier === 0 ? "Direct" : "Checked";
    releasedMarkdown = renderDraftToMarkdown(currentDraft, requiredCautions);
  }

  const totalTokensIn = calls.reduce((s, c) => s + c.tokensIn, 0);
  const totalTokensOut = calls.reduce((s, c) => s + c.tokensOut, 0);
  const totalDurationMs = Date.now() - tStart;

  const meta: PublicReviewMeta = {
    tier: triage.tier,
    outcome,
    statusLabel,
    checks: detReport.checks.map((c) => ({
      id: c.id,
      label: c.label,
      status: c.status,
      note: c.explanation,
    })),
    reviewersRun:
      triage.tier < 2
        ? []
        : reviewerReports.length > 0
          ? reviewerReports.map((r) => ({
              name: r.reviewer === "safety" ? "Safety Reviewer" : "Code Reviewer",
              status: r.verdict,
              issuesFound: r.issues.length,
            }))
          : [
              { name: "Safety Reviewer", status: "skipped", issuesFound: 0 },
              { name: "Code Reviewer", status: "skipped", issuesFound: 0 },
            ],
    fixesApplied: Array.from(new Set(fixesApplied)).slice(0, 6),
    cautions: requiredCautions,
    repairRounds: repairRound,
    elapsedMs: totalDurationMs,
    degradedNote,
  };

  const trace: PipelineTrace = {
    traceId,
    source: params.source,
    createdAt: new Date().toISOString(),
    userId: params.userId ?? null,
    tier: triage.tier,
    triageReason: triage.reason,
    injectionDetected: triage.injectionDetected,
    outcome,
    repairRounds: repairRound,
    totalDurationMs,
    stageTimingsMs,
    deterministicReport: detReport,
    reviewerReports,
    judgeDecision,
    modelsUsed: Array.from(modelsUsed),
    calls,
    totalTokensIn,
    totalTokensOut,
    draftHash: hashStructuredDraft(currentDraft),
    promptPreview: params.userPrompt.slice(0, 160),
  };

  return { outcome, releasedMarkdown, draft: currentDraft, meta, trace };
}
