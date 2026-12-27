import "server-only";
import { hasGeminiApiKey, withGeminiKey } from "@/lib/ai/gemini-balancer";
import { getStudioConfig } from "./config";
import { listLibraryKeys } from "./parts";
import { validateBuilderCode } from "./ast-validator";
import {
  extractTokenUsage,
  StudioBusyError,
  StudioUnavailableError,
  withGeminiRetry,
  type TokenUsage,
} from "./gemini-utils";
import {
  CONNECTION_TYPES,
  CONNECTION_TYPE_META,
  type DesignSpec,
} from "./spec-schema";
import { logStudioUsage } from "./storage";

export interface BuilderResult {
  code: string;
  staticValidationOk: boolean;
  staticErrors: string[];
  model: string;
  usage: TokenUsage;
  latencyMs: number;
}

function buildBuilderSystemPrompt(): string {
  const keys = listLibraryKeys().join(", ");
  const connDocs = CONNECTION_TYPES.map(
    (t) => `${t} (${CONNECTION_TYPE_META[t].symbol} ${CONNECTION_TYPE_META[t].label})`
  ).join(", ");
  return `You are the 3D Concept Studio Builder for InnovativeyoU.
Convert the validated DesignSpec JSON into constrained scene code using ONLY the \`iyu\` helper API.

OUTPUT RULES:
- Return ONLY JavaScript statements (no prose, no explanations, no markdown fences).
- NEVER write raw Three.js, fetch, eval, window, document, globalThis, import, require, localStorage, setTimeout, arrow functions, template literals, or class/function declarations.
- Allowed constructs: calls to iyu.*, Math.*, const/let, literals, simple arithmetic, bounded for loops (<= 200 iterations).
- Every part in spec.parts MUST be created with its exact id, libraryKey, position, rotation, size, and label.
- Create one iyu.label(part.id, part.label) for every part in spec.parts.
- Do NOT invent extra parts not in spec.parts.

ALLOWED API:
iyu.part(libraryKey, { id, position: [x,y,z], rotation: [rx,ry,rz], size: [sx,sy,sz], label })
iyu.box({ id, position, rotation, size, label })
iyu.cylinder({ id, position, rotation, size, label })
iyu.sphere({ id, position, rotation, size, label })
iyu.plate({ id, position, rotation, size, label })
iyu.tube({ id, position, rotation, size, label })
iyu.group(id, [childIds])
iyu.wire(id, [[x,y,z], ...], { radius })
iyu.label(partId, text)
iyu.animate(id, { targets: [partIds], kind, axis, speed })
iyu.camera({ position: [x,y,z], target: [x,y,z] })

CONNECTION TYPES (for reference/labeling):
${connDocs}

VALID libraryKey values:
${keys}`;
}

export async function runBuilderAI(input: {
  spec: DesignSpec;
  failureReport?: string | null;
  uid: string;
  projectId: string;
}): Promise<BuilderResult> {
  if (!hasGeminiApiKey()) {
    throw new StudioUnavailableError("GEMINI_API_KEY is not configured on the server.");
  }

  const cfg = getStudioConfig();
  const model = cfg.builderModel;
  const startedAt = Date.now();

  const prompt = [
    buildBuilderSystemPrompt(),
    `DESIGN SPEC JSON:\n${JSON.stringify(input.spec)}`,
    input.failureReport
      ? `PREVIOUS ATTEMPT FAILED. Fix every issue listed below:\n${input.failureReport.slice(0, 2000)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  try {
    const response = await withGeminiRetry(() =>
      withGeminiKey((ai) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0.1,
            maxOutputTokens: cfg.maxBuilderTokens,
          },
        })
      )
    );

    const latencyMs = Date.now() - startedAt;
    const usage = extractTokenUsage(response);
    const rawCode = response.text ?? "";
    const validation = validateBuilderCode(rawCode, {
      maxLoopIterations: cfg.maxLoopIterations,
    });

    await logStudioUsage({
      uid: input.uid,
      projectId: input.projectId,
      stage: "builder",
      model,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      latencyMs,
      outcome: validation.ok ? "ok" : "validation_failed",
      errorCode: validation.ok ? null : validation.errors[0]?.slice(0, 120) ?? "static_invalid",
    });

    return {
      code: validation.sanitizedCode,
      staticValidationOk: validation.ok,
      staticErrors: validation.errors,
      model,
      usage,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    if (err instanceof StudioBusyError) {
      await logStudioUsage({
        uid: input.uid,
        projectId: input.projectId,
        stage: "builder",
        model,
        promptTokens: null,
        outputTokens: null,
        totalTokens: null,
        latencyMs,
        outcome: "rate_limited",
        errorCode: "429",
      });
      throw err;
    }
    await logStudioUsage({
      uid: input.uid,
      projectId: input.projectId,
      stage: "builder",
      model,
      promptTokens: null,
      outputTokens: null,
      totalTokens: null,
      latencyMs,
      outcome: "error",
      errorCode: err instanceof Error ? err.message.slice(0, 120) : "unknown",
    });
    throw err;
  }
}
