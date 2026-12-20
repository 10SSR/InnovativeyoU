import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { createInitialStages } from "@/lib/workspace/stages";
import { getProjectTemplate } from "@/lib/workspace/templates";

const createSchema = z.object({
  name: z.string().min(2).max(120),
  description: z.string().max(1000).optional().nullable(),
  category: z.string().max(60).optional().nullable(),
  budgetPaise: z.number().int().min(0).optional().nullable(),
  dueDate: z.string().max(40).optional().nullable(),
  templateId: z.string().max(60).optional().nullable(),
  items: z
    .array(z.object({ productId: z.string().min(1), quantity: z.number().int().min(1) }))
    .optional(),
});

const DEFAULT_CHECKLIST = [
  { id: "c1", label: "Define requirements & power budget", done: false },
  { id: "c2", label: "Select & check component compatibility", done: false },
  { id: "c3", label: "Verify wiring pinout & safety checks", done: false },
  { id: "c4", label: "Write & upload firmware", done: false },
  { id: "c5", label: "Bench test & troubleshoot", done: false },
];

export async function GET() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminDb();
  const snap = await db.collection("projects").where("user_id", "==", user.id).get();
  const projects = snap.docs
    .map((d) => ({ ...(d.data() as { updated_at?: string }), id: d.id }))
    .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""));

  return NextResponse.json({ projects });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid project data" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const projRef = db.collection("projects").doc();
  const nowIso = new Date().toISOString();
  const template = getProjectTemplate(parsed.data.templateId);
  const project = {
    id: projRef.id,
    user_id: user.id,
    ownerUid: user.id,
    name: parsed.data.name,
    description: parsed.data.description ?? (template.id !== "blank" ? template.description : null),
    category: parsed.data.category ?? template.category ?? "robotics",
    status: "idea",
    budget_paise: parsed.data.budgetPaise ?? null,
    dueDate: parsed.data.dueDate ?? null,
    checklist: DEFAULT_CHECKLIST,
    created_at: nowIso,
    updated_at: nowIso,
  };

  await projRef.set(project);

  // Initialize 20 lifecycle stages & template requirements in a batch
  const initBatch = db.batch();
  for (const stage of createInitialStages()) {
    initBatch.set(projRef.collection("stages").doc(stage.id), stage);
  }
  for (let i = 0; i < template.defaultRequirements.length; i++) {
    const req = template.defaultRequirements[i]!;
    const reqRef = projRef.collection("requirements").doc();
    initBatch.set(reqRef, {
      id: reqRef.id,
      ...req,
      notes: "",
      createdAt: nowIso,
    });
  }
  const eventRef = projRef.collection("events").doc();
  initBatch.set(eventRef, {
    id: eventRef.id,
    type: "project_created",
    summary: `Created project "${project.name}" (${template.name})`,
    createdAt: nowIso,
  });
  await initBatch.commit();

  // Pre-populate suggested catalogue items for template if no explicit items passed
  if ((!parsed.data.items || parsed.data.items.length === 0) && template.suggestedSlugs.length > 0) {
    const prodSnap = await db
      .collection("products")
      .where("slug", "in", template.suggestedSlugs.slice(0, 10))
      .get();
    if (!prodSnap.empty) {
      const tplBatch = db.batch();
      for (const doc of prodSnap.docs) {
        const itemRef = db.collection("project_items").doc(`${projRef.id}_${doc.id}`);
        tplBatch.set(itemRef, {
          id: itemRef.id,
          project_id: projRef.id,
          product_id: doc.id,
          quantity: 1,
          notes: "From template",
        });
      }
      await tplBatch.commit();
    }
  }

  if (parsed.data.items && parsed.data.items.length > 0) {
    const batch = db.batch();
    for (const item of parsed.data.items) {
      const itemRef = db.collection("project_items").doc(`${projRef.id}_${item.productId}`);
      batch.set(itemRef, {
        id: itemRef.id,
        project_id: projRef.id,
        product_id: item.productId,
        quantity: item.quantity,
        notes: null,
      });
    }
    await batch.commit();
  }

  return NextResponse.json({ project }, { status: 201 });
}
