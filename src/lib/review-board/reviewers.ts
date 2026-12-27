import { Type, type Schema } from "@google/genai";
import { hasGeminiApiKey, withGeminiKey } from "@/lib/ai/gemini-balancer";
import { ReviewerReportSchema } from "./draft-schema";
import { parseReviewJson } from "./normaliser";
import {
  isCircuitOpen,
  recordCircuitFailure,
  recordCircuitSuccess,
  withTimeoutAndRetry,
} from "./circuit-breaker";
import { getCachedReviewerReport, setCachedReviewerReport } from "./cache";
import type { ReviewBoardConfig } from "./config";
import type { DeterministicReport, ReviewerReport, StructuredDraft } from "./types";

const REVIEWER_RESPONSE_SCHEMA: Schema = {
  type: Type.OBJECT,
  required: ["verdict", "issues"],
  properties: {
    verdict: { type: Type.STRING, enum: ["ok", "issues"] },
    issues: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        required: ["severity", "area", "description", "suggestedFix"],
        properties: {
          severity: { type: Type.STRING, enum: ["high", "medium", "low"] },
          area: { type: Type.STRING },
          description: { type: Type.STRING },
          suggestedFix: { type: Type.STRING },
        },
      },
    },
  },
};

const SAFETY_REVIEWER_SYSTEM = `You are the independent Safety Reviewer on InnovativeyoU's hardware Review Board.
Your ONLY job is to flag physical-harm, electrical, thermal, battery, rotating-part, and mains-voltage risks that automated checks may miss.
Look carefully for:
- LiPo/Li-ion charging risks, missing protection/BMS, unattended charging, parallel mismatched cells
- Heat, high current, undersized wires/regulators, short circuits, reversed polarity
- Rotating parts, propellers (must explicitly say "props off" / "wheels off ground" before motor tests)
- Mains AC voltage (110V–240V) hazards
- Unsafe "just try it" or "power it up and see" advice
- Missing practical cautions that should appear in the answer
Be conservative: flag risks rather than softening them. Do NOT rewrite the answer. Return ONLY valid JSON.`;

const CODE_REVIEWER_SYSTEM = `You are the independent Code Reviewer on InnovativeyoU's hardware Review Board.
Your ONLY job is to check the draft's code against the wiring table, parts list, and user intent.
Look carefully for:
- Pin mismatches between code and wiring table
- Missing safe defaults (motors/outputs/ESCs must initialize OFF/LOW/0 in setup())
- Logic bugs, blocking infinite loops, missing arming/failsafe on RC/ESC
- Wrong library or board-specific API usage
- Clear mismatch between described behaviour and actual code
If there is no code in the draft, return {"verdict":"ok","issues":[]}.
Do NOT rewrite the answer. Return ONLY valid JSON.`;

export type ReviewerModelCaller = (args: {
  reviewer: "safety" | "code";
  model: string;
  systemInstruction: string;
  prompt: string;
  timeoutMs: number;
}) => Promise<{ text: string; tokensIn?: number; tokensOut?: number }>;

const defaultGeminiReviewerCaller: ReviewerModelCaller = async ({
  model,
  systemInstruction,
  prompt,
}) => {
  if (!hasGeminiApiKey()) throw new Error("GEMINI_API_KEY is not configured");
  const resp = await withGeminiKey((ai) =>
    ai.models.generateContent({
      model,
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: {
        systemInstruction,
        responseMimeType: "application/json",
        responseSchema: REVIEWER_RESPONSE_SCHEMA,
        temperature: 0.1,
        maxOutputTokens: 1024,
      },
    })
  );
  return {
    text: resp.text ?? "",
    tokensIn: resp.usageMetadata?.promptTokenCount,
    tokensOut: resp.usageMetadata?.candidatesTokenCount,
  };
};

function buildReviewerPayload(
  userPrompt: string,
  draft: StructuredDraft,
  detReport: DeterministicReport
): string {
  return JSON.stringify(
    {
      userRequest: userPrompt.slice(0, 1200),
      deterministicReport: detReport.checks.map((c) => ({
        id: c.id,
        status: c.status,
        explanation: c.explanation,
      })),
      draft: {
        answerMarkdown: draft.answerMarkdown.slice(0, 2500),
        hazards: draft.hazards,
        parts: draft.parts,
        wiring: draft.wiring,
        power: draft.power,
        code: draft.code,
        steps: draft.steps,
        testPlan: draft.testPlan,
      },
    },
    null,
    2
  );
}

async function runSingleReviewer(opts: {
  reviewer: "safety" | "code";
  model: string;
  systemInstruction: string;
  payload: string;
  draftHash: string;
  cfg: ReviewBoardConfig;
  caller: ReviewerModelCaller;
}): Promise<ReviewerReport> {
  const cached = getCachedReviewerReport(opts.draftHash, opts.reviewer);
  if (cached) return cached;

  const breakerKey = `review_board:${opts.reviewer}:${opts.model}`;
  if (isCircuitOpen(breakerKey)) {
    return {
      reviewer: opts.reviewer,
      verdict: "unavailable",
      issues: [],
      durationMs: 0,
      error: "Circuit breaker open after repeated reviewer failures",
    };
  }

  const t0 = Date.now();
  try {
    const res = await withTimeoutAndRetry(
      () =>
        opts.caller({
          reviewer: opts.reviewer,
          model: opts.model,
          systemInstruction: opts.systemInstruction,
          prompt: opts.payload,
          timeoutMs: opts.cfg.perCallTimeoutMs,
        }),
      { timeoutMs: opts.cfg.perCallTimeoutMs, retries: 1, backoffMs: 300 }
    );

    const parsedRaw = parseReviewJson(res.text);
    const parsed = ReviewerReportSchema.safeParse(parsedRaw);
    if (!parsed.success) {
      throw new Error("Invalid reviewer JSON output");
    }

    recordCircuitSuccess(breakerKey);
    const report: ReviewerReport = {
      reviewer: opts.reviewer,
      verdict: parsed.data.issues.length > 0 ? "issues" : parsed.data.verdict,
      issues: parsed.data.issues,
      modelUsed: opts.model,
      durationMs: Date.now() - t0,
      tokensIn: res.tokensIn ?? 0,
      tokensOut: res.tokensOut ?? 0,
      cached: false,
    };

    setCachedReviewerReport(
      opts.draftHash,
      opts.reviewer,
      report,
      opts.cfg.cacheTtlMs,
      opts.cfg.cacheMaxEntries
    );
    return report;
  } catch (err) {
    recordCircuitFailure(
      breakerKey,
      opts.cfg.circuitBreakerFailureThreshold,
      opts.cfg.circuitBreakerResetMs
    );
    return {
      reviewer: opts.reviewer,
      verdict: "unavailable",
      issues: [],
      modelUsed: opts.model,
      durationMs: Date.now() - t0,
      error: err instanceof Error ? err.message.slice(0, 140) : "Reviewer call failed",
    };
  }
}

/**
 * Runs Safety Reviewer and Code Reviewer in parallel for Tier 2 and 3.
 */
export async function runAiReviewers(opts: {
  userPrompt: string;
  draft: StructuredDraft;
  detReport: DeterministicReport;
  draftHash: string;
  cfg: ReviewBoardConfig;
  caller?: ReviewerModelCaller;
}): Promise<ReviewerReport[]> {
  const caller = opts.caller ?? defaultGeminiReviewerCaller;
  const payload = buildReviewerPayload(opts.userPrompt, opts.draft, opts.detReport);

  const [safetyReport, codeReport] = await Promise.all([
    runSingleReviewer({
      reviewer: "safety",
      model: opts.cfg.safetyReviewerModel,
      systemInstruction: SAFETY_REVIEWER_SYSTEM,
      payload,
      draftHash: opts.draftHash,
      cfg: opts.cfg,
      caller,
    }),
    runSingleReviewer({
      reviewer: "code",
      model: opts.cfg.codeReviewerModel,
      systemInstruction: CODE_REVIEWER_SYSTEM,
      payload,
      draftHash: opts.draftHash,
      cfg: opts.cfg,
      caller,
    }),
  ]);

  return [safetyReport, codeReport];
}
