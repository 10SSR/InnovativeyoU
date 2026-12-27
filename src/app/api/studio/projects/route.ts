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
import { createStudioProject, listStudioProjects } from "@/lib/studio/storage";
import { validateDesignSpec } from "@/lib/studio/spec-schema";
import { getLibraryKeySet } from "@/lib/studio/parts";
import { attachVerifiedSkusToSpec } from "@/lib/studio/catalogue-lookup";
import { StudioBusyError, StudioUnavailableError } from "@/lib/studio/gemini-utils";

const createProjectSchema = z.object({
  idea: z.string().trim().min(2).max(1200).optional(),
  simplify: z.boolean().optional(),
  spec: z.unknown().optional(),
  imageBase64: z.string().max(3_000_000).optional(),
  imageMimeType: z.enum(["image/png", "image/jpeg", "image/webp"]).optional(),
});

export async function GET(request: Request) {
  const auth = await resolveStudioRequestAuth(request);
  if (!auth.user) {
    return NextResponse.json(
      { error: "Sign in required", code: auth.authError ? "AUTH_EXPIRED" : "AUTH_REQUIRED" },
      { status: 401 }
    );
  }
  const projects = await listStudioProjects(auth.user.id);
  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const auth = await resolveStudioRequestAuth(request);
  if (!auth.user) {
    return NextResponse.json(
      {
        error: auth.authError
          ? "Your session expired. Please sign in again to continue."
          : "Sign in required to save studio projects",
        code: auth.authError ? "AUTH_EXPIRED" : "AUTH_REQUIRED",
      },
      { status: 401 }
    );
  }
  const user = auth.user;

  try {
    const body = await request.json().catch(() => null);
    const parsed = createProjectSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid payload" },
        { status: 400 }
      );
    }

    if (parsed.data.spec) {
      const validated = validateDesignSpec(parsed.data.spec, getLibraryKeySet());
      if (!validated.ok) {
        return NextResponse.json(
          { error: validated.errors.map((e) => `${e.path}: ${e.message}`).join("; ") },
          { status: 400 }
        );
      }
      const { spec, catalogueByKey } = await attachVerifiedSkusToSpec(validated.spec);
      const { project, version } = await createStudioProject({
        ownerUid: user.id,
        spec,
        changeNote: "Initial concept spec",
        createdBy: "user",
      });
      return NextResponse.json({ project, version, catalogueByKey }, { status: 201 });
    }

    if (!parsed.data.idea) {
      return NextResponse.json({ error: "Provide either an idea or a valid spec." }, { status: 400 });
    }

    const ipHash = hashIp(getClientIp(request));
    const limit = await checkPlannerLimit({ uid: user.id, ipHash });
    if (!limit.allowed) {
      const refId = await recordStudioErrorTrace({
        uid: user.id,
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

    const planned = await runPlannerAI({
      idea: parsed.data.idea,
      simplify: parsed.data.simplify,
      imageBase64: parsed.data.imageBase64,
      imageMimeType: parsed.data.imageMimeType,
      uid: user.id,
      ipHash,
    });

    let project;
    let version;
    try {
      const created = await createStudioProject({
        ownerUid: user.id,
        spec: planned.spec,
        changeNote: parsed.data.simplify
          ? "Simplified initial concept from idea"
          : "Initial concept from idea",
        createdBy: "planner",
        normalizationLog: planned.normalizationLog,
      });
      project = created.project;
      version = created.version;
    } catch (saveErr) {
      console.warn(
        "[studio-projects] cloud save failed; returning preview spec:",
        saveErr instanceof Error ? saveErr.message : saveErr
      );
      return NextResponse.json(
        {
          saved: false,
          saveWarning: "Cloud save is temporarily unavailable — showing your concept preview.",
          spec: planned.spec,
          catalogueByKey: planned.catalogueByKey,
          usage: planned.usage,
          latencyMs: planned.latencyMs,
          attempts: planned.attempts,
          repairAttempts: planned.repairAttempts,
          salvaged: planned.salvaged,
          ladderStep: planned.ladderStep,
          fallbackUsed: planned.fallbackUsed,
          referenceId: planned.referenceId,
          archetypeId: planned.archetypeId,
          cacheKey: planned.cacheKey,
          provenance: planned.provenance,
        },
        { status: 200 }
      );
    }

    return NextResponse.json(
      {
        project,
        version,
        catalogueByKey: planned.catalogueByKey,
        usage: planned.usage,
        latencyMs: planned.latencyMs,
        attempts: planned.attempts,
        repairAttempts: planned.repairAttempts,
        salvaged: planned.salvaged,
        ladderStep: planned.ladderStep,
        fallbackUsed: planned.fallbackUsed,
        referenceId: planned.referenceId,
        archetypeId: planned.archetypeId,
        cacheKey: planned.cacheKey,
        provenance: planned.provenance,
      },
      { status: 201 }
    );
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
      return NextResponse.json({ error: err.message, code: err.code }, { status: 429 });
    }
    if (err instanceof StudioUnavailableError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    console.error("[studio-projects] POST failed:", err);
    const refId = await recordStudioErrorTrace({
      uid: user.id,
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
