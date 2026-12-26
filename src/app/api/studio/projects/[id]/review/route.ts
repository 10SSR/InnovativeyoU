import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { runReviewerAI } from "@/lib/studio/reviewer";
import { getStudioProjectWithVersions } from "@/lib/studio/storage";
import { getStudioLimitsConfig } from "@/lib/studio/limits";

const reviewSchema = z.object({
  version: z.number().int().min(1),
  screenshots: z.object({
    front: z.string().max(1_500_000),
    top: z.string().max(1_500_000),
    iso: z.string().max(1_500_000),
  }),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  }

  const { id } = await params;
  const body = await request.json().catch(() => null);
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid review payload" }, { status: 400 });
  }

  const existing = await getStudioProjectWithVersions(id, user.id);
  if (!existing) {
    return NextResponse.json({ error: "Studio project not found" }, { status: 404 });
  }
  const versionDoc = existing.versions.find((v) => v.version === parsed.data.version);
  if (!versionDoc) {
    return NextResponse.json({ error: "Version not found" }, { status: 404 });
  }

  const limits = await getStudioLimitsConfig();
  const output = await runReviewerAI({
    spec: versionDoc.spec,
    screenshots: parsed.data.screenshots,
    uid: user.id,
    projectId: id,
    enabledOverride: limits.reviewerEnabled,
  });

  return NextResponse.json(output);
}
