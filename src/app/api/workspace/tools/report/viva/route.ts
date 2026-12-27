import { NextResponse } from "next/server";
import { hasGeminiApiKey, withGeminiKey } from "@/lib/ai/gemini-balancer";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getStudioConfig } from "@/lib/studio/config";
import { extractTokenUsage, withGeminiRetry, StudioBusyError } from "@/lib/studio/gemini-utils";
import { logStudioUsage } from "@/lib/studio/storage";

const vivaSchema = z.object({
  title: z.string().min(2).max(160),
  summary: z.string().min(5).max(3000),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = vivaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Provide project title and summary." }, { status: 400 });
  }

  if (!hasGeminiApiKey()) {
    return NextResponse.json(
      { error: "AI Viva Prep is not configured on this server." },
      { status: 503 }
    );
  }

  const { user } = await getCurrentUserAndProfile(request);
  const cfg = getStudioConfig();
  const model = cfg.plannerModel;
  const startedAt = Date.now();

  try {
    const response = await withGeminiRetry(() =>
      withGeminiKey((ai) =>
        ai.models.generateContent({
          model,
          contents: `You are helping a student prepare for a hardware project viva.
Based ONLY on the project details below (do not invent test measurements or specs), generate 5 likely viva questions with short, honest model answers.
Mark every answer as a draft to verify with their faculty guide.

PROJECT TITLE: ${parsed.data.title}
PROJECT DATA:\n${parsed.data.summary}`,
          config: {
            temperature: 0.3,
            maxOutputTokens: 1200,
          },
        })
      )
    );

    const usage = extractTokenUsage(response);
    await logStudioUsage({
      uid: user?.id ?? null,
      projectId: null,
      stage: "planner",
      model,
      promptTokens: usage.promptTokens,
      outputTokens: usage.outputTokens,
      totalTokens: usage.totalTokens,
      latencyMs: Date.now() - startedAt,
      outcome: "ok",
    });

    return NextResponse.json({
      vivaText: response.text ?? "",
      label: "AI draft, check with your guide",
      usage,
    });
  } catch (err) {
    if (err instanceof StudioBusyError) {
      return NextResponse.json({ error: err.message }, { status: 429 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not generate viva questions" },
      { status: 500 }
    );
  }
}
