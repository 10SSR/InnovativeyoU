import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const noteSchema = z.object({
  projectId: z.string().optional(),
  type: z.enum(["note", "wiring", "code", "troubleshooting", "ai_summary"]),
  title: z.string().min(1).max(150),
  content: z.string().max(30000),
});

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = noteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid note payload" }, { status: 400 });
  }

  const db = getAdminDb();
  let projectId = parsed.data.projectId;

  if (!projectId) {
    const snap = await db
      .collection("projects")
      .where("user_id", "==", user.id)
      .limit(1)
      .get();
    if (!snap.empty) {
      projectId = snap.docs[0]!.id;
    } else {
      const ref = db.collection("projects").doc();
      const nowIso = new Date().toISOString();
      await ref.set({
        id: ref.id,
        user_id: user.id,
        name: "AI Saved Notes",
        status: "idea",
        checklist: [],
        created_at: nowIso,
        updated_at: nowIso,
      });
      projectId = ref.id;
    }
  } else {
    const own = await db.collection("projects").doc(projectId).get();
    if (!own.exists || own.data()?.user_id !== user.id) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
  }

  const noteRef = db.collection("project_notes").doc();
  const note = {
    id: noteRef.id,
    project_id: projectId,
    type: parsed.data.type,
    title: parsed.data.title,
    content: parsed.data.content,
    version: 1,
    created_at: new Date().toISOString(),
  };
  await noteRef.set(note);
  return NextResponse.json({ note }, { status: 201 });
}
