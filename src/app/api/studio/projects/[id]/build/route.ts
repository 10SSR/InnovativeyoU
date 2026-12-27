import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveStudioRequestAuth } from "@/lib/studio/auth-helper";
import { getAdminDb } from "@/lib/firebase/admin";
import { checkBuildLimit } from "@/lib/studio/limits";
import { getStudioConfig } from "@/lib/studio/config";
import { runBuilderAI } from "@/lib/studio/builder";
import { generateDeterministicIyuCode } from "@/lib/studio/checker";
import { validateBuilderCode } from "@/lib/studio/ast-validator";
import { getStudioProjectWithVersions, type StudioBuildDoc } from "@/lib/studio/storage";
import { StudioBusyError, StudioUnavailableError } from "@/lib/studio/gemini-utils";

const buildRequestSchema = z.object({
  version: z.number().int().min(1),
  attempt: z.number().int().min(1).max(3).default(1),
  buildId: z.string().optional(),
  failureReport: z.string().max(2500).optional().nullable(),
  useDeterministicFallback: z.boolean().optional(),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await resolveStudioRequestAuth(request);
  const user = auth.user;
  if (!user) {
    return NextResponse.json({ error: "Sign in required to build 3D models" }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = buildRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid build request" }, { status: 400 });
    }

    const cfg = getStudioConfig();
    const maxAttempts = cfg.maxRepairRounds + 1; // 2 repair rounds = 3 total attempts
    if (parsed.data.attempt > maxAttempts) {
      return NextResponse.json(
        { error: `Maximum repair rounds (${cfg.maxRepairRounds}) reached.` },
        { status: 400 }
      );
    }

    const existing = await getStudioProjectWithVersions(id, user.id);
    if (!existing) {
      return NextResponse.json({ error: "Studio project not found" }, { status: 404 });
    }
    if (existing.project.approvedVersion !== parsed.data.version) {
      return NextResponse.json(
        { error: "Approve this version before building the 3D model." },
        { status: 400 }
      );
    }

    const versionDoc = existing.versions.find((v) => v.version === parsed.data.version);
    if (!versionDoc) {
      return NextResponse.json({ error: "Version not found" }, { status: 404 });
    }

    if (parsed.data.attempt === 1) {
      const limit = await checkBuildLimit(user.id);
      if (!limit.allowed) {
        return NextResponse.json({ error: limit.reason }, { status: 429 });
      }
    }

    let code = "";
    let staticValidationOk = false;
    let staticErrors: string[] = [];
    let promptTokens: number | null = null;
    let outputTokens: number | null = null;
    let totalTokens: number | null = null;
    let latencyMs = 0;

    if (parsed.data.useDeterministicFallback) {
      const started = Date.now();
      code = generateDeterministicIyuCode(versionDoc.spec);
      const val = validateBuilderCode(code, { maxLoopIterations: cfg.maxLoopIterations });
      staticValidationOk = val.ok;
      staticErrors = val.errors;
      latencyMs = Date.now() - started;
    } else {
      try {
        const res = await runBuilderAI({
          spec: versionDoc.spec,
          failureReport: parsed.data.failureReport ?? null,
          uid: user.id,
          projectId: id,
        });
        code = res.code;
        staticValidationOk = res.staticValidationOk;
        staticErrors = res.staticErrors;
        promptTokens = res.usage.promptTokens;
        outputTokens = res.usage.outputTokens;
        totalTokens = res.usage.totalTokens;
        latencyMs = res.latencyMs;
      } catch (err) {
        if (err instanceof StudioBusyError) {
          throw err;
        }
        // Always fall back cleanly to deterministic 3D code so users NEVER see internal key errors or "Build stopped"
        console.warn(
          "[studio-build] AI builder unavailable, using deterministic fallback:",
          err instanceof Error ? err.message : err
        );
        const started = Date.now();
        code = generateDeterministicIyuCode(versionDoc.spec);
        const val = validateBuilderCode(code, { maxLoopIterations: cfg.maxLoopIterations });
        staticValidationOk = val.ok;
        staticErrors = val.errors;
        latencyMs = Date.now() - started;
      }
    }

    let buildId = parsed.data.buildId || `local-${Date.now().toString(36)}`;
    try {
      const db = getAdminDb();
      const projectRef = db.collection("studioProjects").doc(id);
      buildId = parsed.data.buildId || db.collection("_").doc().id;
      const buildRef = projectRef.collection("builds").doc(buildId);
      const now = new Date().toISOString();

      const attemptRecord = {
        attempt: parsed.data.attempt,
        code,
        staticValidationOk,
        staticErrors,
        checkerReport: null,
        reviewerResult: null,
        promptTokens,
        outputTokens,
        totalTokens,
        latencyMs,
        outcome: staticValidationOk ? ("passed" as const) : ("failed_static" as const),
        errorSummary: staticValidationOk ? null : staticErrors.slice(0, 3).join("; "),
      };

      let timer: ReturnType<typeof setTimeout> | undefined;
      await Promise.race([
        (async () => {
          const existingBuildSnap = await buildRef.get();
          if (!existingBuildSnap.exists) {
            const buildDoc: StudioBuildDoc = {
              id: buildId,
              projectId: id,
              version: parsed.data.version,
              status: "running",
              attempts: [attemptRecord],
              finalCode: staticValidationOk ? code : null,
              failureSummary: null,
              createdAt: now,
              updatedAt: now,
            };
            await buildRef.set(buildDoc);
          } else {
            const current = existingBuildSnap.data() as StudioBuildDoc;
            await buildRef.update({
              attempts: [...current.attempts, attemptRecord],
              finalCode: staticValidationOk ? code : current.finalCode,
              updatedAt: now,
            });
          }
          await projectRef.update({
            status: staticValidationOk ? "built" : "partial",
            updatedAt: now,
          });
        })(),
        new Promise<void>((resolve) => {
          timer = setTimeout(() => resolve(), 2500);
        }),
      ]).finally(() => {
        if (timer) clearTimeout(timer);
      });
    } catch (dbErr) {
      console.warn(
        "[studio-build] build persistence skipped (non-fatal):",
        dbErr instanceof Error ? dbErr.message : dbErr
      );
    }

    return NextResponse.json({
      buildId,
      attempt: parsed.data.attempt,
      maxAttempts,
      code,
      staticValidationOk,
      staticErrors,
      usage: { promptTokens, outputTokens, totalTokens },
      latencyMs,
    });
  } catch (err) {
    if (err instanceof StudioBusyError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 429 });
    }
    if (err instanceof StudioUnavailableError) {
      return NextResponse.json(
        { error: "AI 3D enhancer is temporarily unavailable. Opening direct 3D view instead.", code: err.code },
        { status: 503 }
      );
    }
    console.warn("[studio-build] failed:", err instanceof Error ? err.message : err);
    return NextResponse.json(
      { error: "AI 3D enhancer is temporarily unavailable." },
      { status: 500 }
    );
  }
}
