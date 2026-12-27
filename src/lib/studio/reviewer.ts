import "server-only";
import { hasGeminiApiKey, withGeminiKey } from "@/lib/ai/gemini-balancer";
import { z } from "zod";
import { getStudioConfig } from "./config";
import {
  extractJsonObject,
  extractTokenUsage,
  StudioBusyError,
  withGeminiRetry,
  type TokenUsage,
} from "./gemini-utils";
import type { DesignSpec } from "./spec-schema";
import { logStudioUsage } from "./storage";

const reviewerResponseSchema = z.object({
  ok: z.boolean(),
  issues: z
    .array(
      z.object({
        partId: z.string().optional(),
        severity: z.enum(["high", "low"]),
        description: z.string().max(300),
      })
    )
    .max(20)
    .default([]),
});

export type ReviewerResult = z.infer<typeof reviewerResponseSchema>;

export interface RunReviewerOutput {
  result: ReviewerResult;
  triggeredRepair: boolean;
  model: string;
  usage: TokenUsage;
  latencyMs: number;
  skipped: boolean;
}

function dataUrlToInlinePart(dataUrl: string): { inlineData: { data: string; mimeType: string } } | null {
  const m = dataUrl.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
  if (!m) return null;
  return {
    inlineData: {
      mimeType: m[1]!,
      data: m[2]!,
    },
  };
}

export async function runReviewerAI(input: {
  spec: DesignSpec;
  screenshots: { front: string; top: string; iso: string };
  uid: string;
  projectId: string;
  enabledOverride?: boolean;
}): Promise<RunReviewerOutput> {
  const cfg = getStudioConfig();
  const enabled = input.enabledOverride ?? cfg.reviewerEnabled;
  const model = cfg.reviewerModel;

  if (!enabled || !hasGeminiApiKey()) {
    return {
      result: { ok: true, issues: [] },
      triggeredRepair: false,
      model,
      usage: { promptTokens: null, outputTokens: null, totalTokens: null },
      latencyMs: 0,
      skipped: true,
    };
  }

  const startedAt = Date.now();

  const contents: Array<string | { inlineData: { data: string; mimeType: string } }> = [
    `You are the 3D Concept Studio Reviewer.
Compare the 3 screenshots (front, top, isometric) with the DesignSpec JSON.
Return ONLY valid JSON: { "ok": boolean, "issues": [{ "partId": "optional id", "severity": "high"|"low", "description": "plain description" }] }.
Only mark "high" severity for clear structural defects (parts severely floating, missing, inverted, or overlapping badly). Do NOT rewrite code.`,
    `DESIGN SPEC:\n${JSON.stringify({
      title: input.spec.title,
      parts: input.spec.parts.map((p) => ({
        id: p.id,
        libraryKey: p.libraryKey,
        label: p.label,
        size: p.size,
        position: p.position,
      })),
    })}`,
  ];

  for (const [view, url] of [
    ["front", input.screenshots.front],
    ["top", input.screenshots.top],
    ["iso", input.screenshots.iso],
  ] as const) {
    const part = dataUrlToInlinePart(url);
    if (part) {
      contents.push(`Screenshot view: ${view}`);
      contents.push(part);
    }
  }

  try {
    const response = await withGeminiRetry(() =>
      withGeminiKey((ai) =>
        ai.models.generateContent({
          model,
          contents,
          config: {
            responseMimeType: "application/json",
            temperature: 0.1,
            maxOutputTokens: 1024,
          },
        })
      )
    );

    const latencyMs = Date.now() - startedAt;
    const usage = extractTokenUsage(response);
    const parsedJson = extractJsonObject(response.text ?? "{}");
    const validated = reviewerResponseSchema.safeParse(parsedJson);
    const result: ReviewerResult = validated.success
      ? validated.data
      : { ok: true, issues: [] };
    const triggeredRepair = result.issues.some((i) => i.severity === "high");

    await logStudioUsage({
      uid: input.uid,
      projectId: input.projectId,
      stage: "reviewer",
      model,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      latencyMs,
      outcome: "ok",
    });

    return { result, triggeredRepair, model, usage, latencyMs, skipped: false };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    await logStudioUsage({
      uid: input.uid,
      projectId: input.projectId,
      stage: "reviewer",
      model,
      promptTokens: null,
      outputTokens: null,
      totalTokens: null,
      latencyMs,
      outcome: err instanceof StudioBusyError ? "rate_limited" : "error",
      errorCode: err instanceof Error ? err.message.slice(0, 120) : "unknown",
    });
    return {
      result: { ok: true, issues: [] },
      triggeredRepair: false,
      model,
      usage: { promptTokens: null, outputTokens: null, totalTokens: null },
      latencyMs,
      skipped: true,
    };
  }
}
