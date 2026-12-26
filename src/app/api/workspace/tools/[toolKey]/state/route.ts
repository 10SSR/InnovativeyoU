import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

const saveStateSchema = z.object({
  projectId: z.string().min(1),
  state: z.record(z.string(), z.unknown()),
  schemaVersion: z.number().int().min(1).default(1),
  saveOutput: z
    .object({
      kind: z.string().min(1).max(60),
      payload: z.unknown(),
    })
    .optional(),
});

export async function GET(
  request: Request,
  { params }: { params: Promise<{ toolKey: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  if (!isFirebaseAdminConfigured()) return NextResponse.json({ state: null });

  const { toolKey } = await params;
  const projectId = new URL(request.url).searchParams.get("projectId");
  if (!projectId) return NextResponse.json({ error: "projectId required" }, { status: 400 });

  const db = getAdminDb();
  const projectSnap = await db.collection("projects").doc(projectId).get();
  if (!projectSnap.exists || projectSnap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const stateSnap = await projectSnap.ref.collection("toolState").doc(toolKey).get();
  return NextResponse.json({ state: stateSnap.exists ? stateSnap.data() : null });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ toolKey: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const { toolKey } = await params;
  const body = await request.json().catch(() => null);
  const parsed = saveStateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const db = getAdminDb();
  const projectRef = db.collection("projects").doc(parsed.data.projectId);
  const projectSnap = await projectRef.get();
  if (!projectSnap.exists || projectSnap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  await projectRef.collection("toolState").doc(toolKey).set({
    state: parsed.data.state,
    schemaVersion: parsed.data.schemaVersion,
    updatedAt: now,
  });

  if (parsed.data.saveOutput) {
    await projectRef.collection("toolOutputs").add({
      toolKey,
      kind: parsed.data.saveOutput.kind,
      payload: parsed.data.saveOutput.payload,
      createdAt: now,
    });
  }

  return NextResponse.json({ ok: true, updatedAt: now });
}
