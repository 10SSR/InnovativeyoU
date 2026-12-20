import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { compileSketch } from "@/lib/workspace/code/compile-service";

const compileSchema = z.object({
  code: z.string().min(1).max(131072),
  boardFqbn: z.string().min(3).max(80).default("arduino:avr:uno"),
  sketchName: z.string().min(1).max(40).default("sketch"),
});

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = compileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid compile payload" },
      { status: 400 }
    );
  }

  const result = await compileSketch(parsed.data);
  if (!result.configured) {
    return NextResponse.json(result, { status: 503 });
  }
  return NextResponse.json(result, { status: result.ok ? 200 : 422 });
}
