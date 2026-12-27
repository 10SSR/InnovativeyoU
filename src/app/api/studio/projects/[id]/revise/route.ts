import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { checkRevisionLimit } from "@/lib/studio/limits";
import {
  PlannerNeedsMoreInfoError,
  PlannerValidationError,
  runPlannerAI,
} from "@/lib/studio/planner";
import { appendStudioVersion, getStudioProjectWithVersions } from "@/lib/studio/storage";
import { diffDesignSpecs } from "@/lib/studio/spec-schema";
import { StudioBusyError, StudioUnavailableError } from "@/lib/studio/gemini-utils";

const reviseSchema = z.object({
  message: z.string().trim().min(2).max(1200).optional(),
  simplify: z.boolean().optional(),
  upgradeFromSpec: z.boolean().optional(),
  baseVersion: z.number().int().min(1).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = reviseSchema.safeParse(body);
    if (!parsed.success || (!parsed.data.message && !parsed.data.simplify && !parsed.data.upgradeFromSpec)) {
      return NextResponse.json(
        { error: "Provide a revision message or upgrade option." },
        { status: 400 }
      );
    }

    const existing = await getStudioProjectWithVersions(id, user.id);
    if (!existing) {
      return NextResponse.json({ error: "Studio project not found" }, { status: 404 });
    }

    const baseVersionDoc = parsed.data.baseVersion
      ? existing.versions.find((v) => v.version === parsed.data.baseVersion)
      : existing.versions[0];
    if (!baseVersionDoc) {
      return NextResponse.json({ error: "Base version not found" }, { status: 404 });
    }

    const limit = await checkRevisionLimit(user.id, id);
    if (!limit.allowed) {
      return NextResponse.json({ error: limit.reason }, { status: 429 });
    }

    const planned = await runPlannerAI({
      idea: parsed.data.upgradeFromSpec ? baseVersionDoc.spec.summary : undefined,
      currentSpec: baseVersionDoc.spec,
      revisionRequest: parsed.data.message,
      simplify: parsed.data.simplify,
      upgradeFromSpec: parsed.data.upgradeFromSpec,
      uid: user.id,
      projectId: id,
    });

    const diff = diffDesignSpecs(baseVersionDoc.spec, planned.spec);
    const changeNote = parsed.data.upgradeFromSpec
      ? "Upgraded detail from starter concept"
      : parsed.data.simplify
        ? "Simplified design"
        : (parsed.data.message ?? "Revised concept").slice(0, 120);

    const newVersion = await appendStudioVersion({
      projectId: id,
      ownerUid: user.id,
      spec: planned.spec,
      changeNote,
      createdBy: "planner",
      normalizationLog: planned.normalizationLog,
    });

    if (!newVersion) {
      return NextResponse.json({ error: "Failed to save revised version" }, { status: 500 });
    }

    return NextResponse.json({
      version: newVersion,
      diff,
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
      return NextResponse.json({ error: err.message, code: err.code }, { status: 429 });
    }
    if (err instanceof StudioUnavailableError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json(
      {
        error: "Could not update the design spec right now. Please try again.",
        details: err instanceof Error ? err.message : undefined,
      },
      { status: 500 }
    );
  }
}
