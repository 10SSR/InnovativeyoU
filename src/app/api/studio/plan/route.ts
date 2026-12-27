import { NextResponse } from "next/server";
import { z } from "zod";
import { getClientIp } from "@/lib/security/rate-limit";
import { resolveStudioRequestAuth } from "@/lib/studio/auth-helper";
import { checkPlannerLimit, hashIp } from "@/lib/studio/limits";
import {
  PlannerNeedsMoreInfoError,
  PlannerValidationError,
  runPlannerAI,
} from "@/lib/studio/planner";
import { recordStudioErrorTrace } from "@/lib/studio/planner-traces";
import { StudioBusyError, StudioUnavailableError } from "@/lib/studio/gemini-utils";

const planRequestSchema = z.object({
  idea: z.string().trim().min(1, "Describe your project idea first").max(1200),
  simplify: z.boolean().optional(),
  upgradeFromSpec: z.boolean().optional(),
  currentSpec: z.unknown().optional(),
  imageBase64: z.string().max(3_000_000).optional(),
  imageMimeType: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const parsed = planRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid request" },
        { status: 400 }
      );
    }

    const auth = await resolveStudioRequestAuth(request);
    if (auth.hadBearerToken && auth.authError) {
      const refId = await recordStudioErrorTrace({
        uid: null,
        idea: parsed.data.idea,
        stage: "planner",
        error: new Error(`Auth error: ${auth.authError}`),
        statusCode: 401,
      });
      return NextResponse.json(
        {
          error: "Your session expired. Please sign in again to continue.",
          code: "AUTH_EXPIRED",
          referenceId: refId,
        },
        { status: 401 }
      );
    }

    const user = auth.user;
    const ipHash = hashIp(getClientIp(request));

    const limit = await checkPlannerLimit({ uid: user?.id ?? null, ipHash });
    if (!limit.allowed) {
      const refId = await recordStudioErrorTrace({
        uid: user?.id ?? null,
        idea: parsed.data.idea,
        stage: "planner",
        error: new Error(limit.reason ?? "Rate limit reached"),
        statusCode: limit.status ?? 429,
      });
      return NextResponse.json(
        { error: limit.reason, referenceId: refId, code: "RATE_LIMITED" },
        { status: limit.status ?? 429 }
      );
    }

    const result = await runPlannerAI({
      idea: parsed.data.idea,
      simplify: parsed.data.simplify,
      upgradeFromSpec: parsed.data.upgradeFromSpec,
      currentSpec: parsed.data.upgradeFromSpec
        ? (parsed.data.currentSpec as import("@/lib/studio/spec-schema").DesignSpec | undefined)
        : undefined,
      imageBase64: parsed.data.imageBase64,
      imageMimeType: parsed.data.imageMimeType,
      uid: user?.id ?? null,
      ipHash,
    });

    return NextResponse.json({
      spec: result.spec,
      catalogueByKey: result.catalogueByKey,
      usage: result.usage,
      latencyMs: result.latencyMs,
      attempts: result.attempts,
      repairAttempts: result.repairAttempts,
      salvaged: result.salvaged,
      normalizationLog: result.normalizationLog,
      ladderStep: result.ladderStep,
      fallbackUsed: result.fallbackUsed,
      referenceId: result.referenceId,
      archetypeId: result.archetypeId,
      saved: false,
    });
  } catch (err) {
    if (err instanceof PlannerNeedsMoreInfoError) {
      return NextResponse.json(
        {
          needsMoreInfo: true,
          conversational: true,
          reason: err.reason,
          questions: err.questions,
          code: err.code,
        },
        { status: 200 }
      );
    }
    if (err instanceof PlannerValidationError) {
      return NextResponse.json(
        {
          error: err.userMessage,
          details: err.technicalDetails,
          attempts: err.attempts,
          code: err.code,
        },
        { status: err.status }
      );
    }
    if (err instanceof StudioBusyError) {
      const refId = await recordStudioErrorTrace({
        uid: null,
        idea: "",
        stage: "planner",
        error: err,
        statusCode: 429,
      });
      return NextResponse.json(
        { error: err.message, code: err.code, referenceId: refId },
        { status: 429 }
      );
    }
    if (err instanceof StudioUnavailableError) {
      const refId = await recordStudioErrorTrace({
        uid: null,
        idea: "",
        stage: "planner",
        error: err,
        statusCode: 503,
      });
      return NextResponse.json(
        { error: err.message, code: err.code, referenceId: refId },
        { status: 503 }
      );
    }
    const refId = await recordStudioErrorTrace({
      uid: null,
      idea: "",
      stage: "planner",
      error: err,
      statusCode: 500,
    });
    return NextResponse.json(
      {
        error: "Something went wrong on our side.",
        referenceId: refId,
        details: err instanceof Error ? err.message : undefined,
      },
      { status: 500 }
    );
  }
}
