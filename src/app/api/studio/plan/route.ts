import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getClientIp } from "@/lib/security/rate-limit";
import { checkPlannerLimit, hashIp } from "@/lib/studio/limits";
import { runPlannerAI } from "@/lib/studio/planner";
import { StudioBusyError, StudioUnavailableError } from "@/lib/studio/gemini-utils";

const planRequestSchema = z.object({
  idea: z.string().trim().min(5, "Describe your project in at least 5 characters").max(1200),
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

    const { user } = await getCurrentUserAndProfile(request);
    const ipHash = hashIp(getClientIp(request));

    const limit = await checkPlannerLimit({ uid: user?.id ?? null, ipHash });
    if (!limit.allowed) {
      return NextResponse.json({ error: limit.reason }, { status: limit.status ?? 429 });
    }

    const result = await runPlannerAI({
      idea: parsed.data.idea,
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
      saved: false,
    });
  } catch (err) {
    if (err instanceof StudioBusyError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 429 });
    }
    if (err instanceof StudioUnavailableError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: 503 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not generate design spec" },
      { status: 500 }
    );
  }
}
