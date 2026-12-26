import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { approveStudioVersion } from "@/lib/studio/storage";

const approveSchema = z.object({
  version: z.number().int().min(1),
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
  const parsed = approveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid version number" }, { status: 400 });
  }

  const updated = await approveStudioVersion(id, user.id, parsed.data.version);
  if (!updated) {
    return NextResponse.json({ error: "Studio project or version not found" }, { status: 404 });
  }

  return NextResponse.json({ project: updated });
}
