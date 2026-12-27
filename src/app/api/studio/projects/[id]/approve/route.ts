import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveStudioRequestAuth } from "@/lib/studio/auth-helper";
import { approveStudioVersion } from "@/lib/studio/storage";

const approveSchema = z.object({
  version: z.number().int().min(1),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await resolveStudioRequestAuth(request);
    if (!auth.user) {
      return NextResponse.json({ error: "Sign in required" }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const parsed = approveSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid version number" }, { status: 400 });
    }

    const updated = await approveStudioVersion(id, auth.user.id, parsed.data.version);
    if (!updated) {
      return NextResponse.json(
        { error: "Studio project or version not found", quotaFallback: true },
        { status: 404 }
      );
    }

    return NextResponse.json({ project: updated });
  } catch (err) {
    console.warn(
      "[studio-approve] failed:",
      err instanceof Error ? err.message : err
    );
    return NextResponse.json(
      { error: "Cloud approval temporarily unavailable.", quotaFallback: true },
      { status: 503 }
    );
  }
}
