import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveStudioRequestAuth } from "@/lib/studio/auth-helper";
import { checkRevisionLimit } from "@/lib/studio/limits";
import { hasGeminiApiKey } from "@/lib/ai/gemini-balancer";
import {
  PlannerNeedsMoreInfoError,
  PlannerValidationError,
  runPlannerAI,
} from "@/lib/studio/planner";
import { enhanceDesignSpec, reviseDesignSpecDeterministically } from "@/lib/studio/spec-editor";
import { attachVerifiedSkusToSpec } from "@/lib/studio/catalogue-lookup";
import { appendStudioVersion, getStudioProjectWithVersions } from "@/lib/studio/storage";
import { diffDesignSpecs } from "@/lib/studio/spec-schema";
import { StudioBusyError, StudioUnavailableError } from "@/lib/studio/gemini-utils";

const reviseSchema = z.object({
  message: z.string().trim().min(2).max(1200).optional(),
  simplify: z.boolean().optional(),
  upgradeFromSpec: z.boolean().optional(),
  enhanceFocus: z.string().trim().max(400).optional(),
  baseVersion: z.number().int().min(1).optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await resolveStudioRequestAuth(request);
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

    // Use real Designer + Critic deterministic engine when AI key is absent
    // (or as silent fallback if AI planner fails/returns nothing new).
    let nextSpec = baseVersionDoc.spec;
    let catalogueByKey: Record<string, import("@/lib/studio/parts/types").CatalogueMatch | null> = {};
    let diff = diffDesignSpecs(baseVersionDoc.spec, baseVersionDoc.spec);
    let summary = "";
    let noFurtherImprovements = false;
    let cannotDoReason: string | undefined;
    let normalizationLog: import("@/lib/studio/spec-schema").NormalizationLogEntry[] = [];
    let usage: import("@/lib/studio/gemini-utils").TokenUsage = {
      promptTokens: null,
      outputTokens: null,
      totalTokens: null,
    };
    let latencyMs = 0;
    let attempts = 1;
    let repairAttempts = 0;
    let salvaged = false;
    let ladderStep = "designer_critic";
    let fallbackUsed = true;
    let referenceId = "";
    let archetypeId = "";

    const aiAvailable = hasGeminiApiKey();
    if (aiAvailable) {
      try {
        const planned = await runPlannerAI({
          idea: existing.project.title || baseVersionDoc.spec.title,
          currentSpec: baseVersionDoc.spec,
          revisionRequest: parsed.data.upgradeFromSpec
            ? (parsed.data.enhanceFocus || "Add realistic family-appropriate details while keeping the user's intent.")
            : parsed.data.message,
          simplify: parsed.data.simplify,
          upgradeFromSpec: parsed.data.upgradeFromSpec,
          uid: user.id,
          projectId: id,
        });
        nextSpec = planned.spec;
        catalogueByKey = planned.catalogueByKey;
        diff = diffDesignSpecs(baseVersionDoc.spec, planned.spec);
        summary = diff.summaryLines.slice(0, 3).join("; ");
        normalizationLog = planned.normalizationLog;
        usage = planned.usage;
        latencyMs = planned.latencyMs;
        attempts = planned.attempts;
        repairAttempts = planned.repairAttempts;
        salvaged = planned.salvaged;
        ladderStep = planned.ladderStep;
        fallbackUsed = planned.fallbackUsed;
        referenceId = planned.referenceId;
        archetypeId = planned.archetypeId;
      } catch (err) {
        if (err instanceof PlannerNeedsMoreInfoError) throw err;
        // Silent retry/fallback into deterministic Designer+Critic engine
      }
    }

    const aiProducedChange =
      aiAvailable &&
      (nextSpec.parts.length !== baseVersionDoc.spec.parts.length ||
        (nextSpec.shapes?.length ?? 0) !== (baseVersionDoc.spec.shapes?.length ?? 0) ||
        diff.summaryLines.length > 0);

    if (!aiProducedChange && !parsed.data.simplify) {
      const edited = parsed.data.upgradeFromSpec
        ? enhanceDesignSpec(baseVersionDoc.spec, { focus: parsed.data.enhanceFocus })
        : reviseDesignSpecDeterministically(baseVersionDoc.spec, parsed.data.message ?? "");
      nextSpec = edited.spec;
      diff = edited.diff;
      summary = edited.summary;
      noFurtherImprovements = Boolean(edited.noFurtherImprovements);
      cannotDoReason = edited.cannotDoReason;
      const attached = await attachVerifiedSkusToSpec(nextSpec);
      nextSpec = attached.spec;
      catalogueByKey = attached.catalogueByKey;

      if (!edited.changed) {
        return NextResponse.json({
          version: null,
          changed: false,
          noFurtherImprovements,
          cannotDoReason,
          summary,
          diff,
          catalogueByKey,
        });
      }
    }

    const changeNote = parsed.data.upgradeFromSpec
      ? `Enhanced: ${summary || "added realistic detail"}`.slice(0, 120)
      : parsed.data.simplify
        ? "Simplified design"
        : (parsed.data.message ?? "Revised concept").slice(0, 120);

    const newVersion = await appendStudioVersion({
      projectId: id,
      ownerUid: user.id,
      spec: nextSpec,
      changeNote,
      createdBy: "planner",
      normalizationLog,
    });

    if (!newVersion) {
      return NextResponse.json({ error: "Failed to save revised version" }, { status: 500 });
    }

    return NextResponse.json({
      version: newVersion,
      changed: true,
      noFurtherImprovements: false,
      summary,
      diff,
      catalogueByKey,
      usage,
      latencyMs,
      attempts,
      repairAttempts,
      salvaged,
      ladderStep,
      fallbackUsed,
      referenceId,
      archetypeId,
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
