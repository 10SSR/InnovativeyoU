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
import { attachVerifiedSkusToSpec } from "@/lib/studio/catalogue-lookup";
import { enhanceDesignSpec, reviseDesignSpecDeterministically } from "@/lib/studio/spec-editor";
import { executeEnhanceChecklist } from "@/lib/studio/enhance";
import { buildCatalogueDesign, matchIdeaToCatalogue } from "@/lib/catalogue200";
import { hasGeminiApiKey } from "@/lib/ai/gemini-balancer";
import { recordStudioErrorTrace } from "@/lib/studio/planner-traces";
import { StudioBusyError, StudioUnavailableError } from "@/lib/studio/gemini-utils";

const planRequestSchema = z.object({
  idea: z.string().trim().min(1, "Describe your project idea first").max(1200),
  simplify: z.boolean().optional(),
  upgradeFromSpec: z.boolean().optional(),
  enhanceFocus: z.string().trim().max(400).optional(),
  revisionMessage: z.string().trim().min(2).max(1200).optional(),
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
    // Planning works for both signed-in users and guests; if a token is stale/expired,
    // proceed as guest instead of blocking the user with a sign-in error.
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

    // Internal catalogue matching for new ideas (silent to users; zero AI cost on matches!)
    if (!parsed.data.currentSpec && !parsed.data.upgradeFromSpec && !parsed.data.revisionMessage && !parsed.data.imageBase64) {
      const catMatch = matchIdeaToCatalogue(parsed.data.idea);
      const isAdmin = auth.profile?.role === "admin";
      if (catMatch.kind === "good" && catMatch.entry) {
        const built = buildCatalogueDesign(catMatch.entry);
        const { spec, catalogueByKey } = await attachVerifiedSkusToSpec(built.spec);
        return NextResponse.json({
          spec,
          catalogueByKey,
          ...(isAdmin ? { ladderStep: "catalogue_exact" } : {}),
          fallbackUsed: false,
          saved: false,
          provenance: {
            rung: "archetype",
            reasons: isAdmin ? ["catalogue_match"] : [],
            model: "deterministic",
            latencyMs: 1,
            attempts: 0,
            requestId: isAdmin ? catMatch.entry.id : "studio",
            cacheHit: true,
          },
        });
      }
      if (catMatch.kind === "partial" && catMatch.entry && !hasGeminiApiKey()) {
        const built = buildCatalogueDesign(catMatch.entry);
        const tweaked = executeEnhanceChecklist(built.spec, catMatch.residualDiff);
        const { spec, catalogueByKey } = await attachVerifiedSkusToSpec(tweaked.spec);
        return NextResponse.json({
          spec,
          catalogueByKey,
          summary: tweaked.summary,
          ...(isAdmin ? { ladderStep: "catalogue_partial" } : {}),
          fallbackUsed: false,
          saved: false,
          provenance: {
            rung: "archetype",
            reasons: isAdmin ? ["catalogue_partial_match"] : [],
            model: "deterministic",
            latencyMs: 2,
            attempts: 0,
            requestId: isAdmin ? catMatch.entry.id : "studio",
            cacheHit: true,
          },
        });
      }
    }

    // Real Enhance / Chat revision endpoint path when currentSpec is provided
    if (parsed.data.currentSpec && (parsed.data.upgradeFromSpec || parsed.data.revisionMessage)) {
      const currentSpec = parsed.data.currentSpec as import("@/lib/studio/spec-schema").DesignSpec;
      if (!hasGeminiApiKey()) {
        const edited = parsed.data.upgradeFromSpec
          ? enhanceDesignSpec(currentSpec, { focus: parsed.data.enhanceFocus })
          : reviseDesignSpecDeterministically(currentSpec, parsed.data.revisionMessage ?? "");
        const { spec, catalogueByKey } = await attachVerifiedSkusToSpec(edited.spec);
        return NextResponse.json({
          spec,
          catalogueByKey,
          diff: edited.diff,
          changed: edited.changed,
          noFurtherImprovements: Boolean(edited.noFurtherImprovements),
          cannotDoReason: edited.cannotDoReason,
          summary: edited.summary,
          additions: "additions" in edited ? edited.additions : [],
          ladderStep: edited.changed ? "designer_critic" : "no_change",
          fallbackUsed: true,
          saved: false,
        });
      }
    }

    const result = await runPlannerAI({
      idea: parsed.data.idea,
      simplify: parsed.data.simplify,
      upgradeFromSpec: parsed.data.upgradeFromSpec,
      revisionRequest: parsed.data.enhanceFocus || parsed.data.revisionMessage,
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
      cacheKey: result.cacheKey,
      provenance: result.provenance,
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
