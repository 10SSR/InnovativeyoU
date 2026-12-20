import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const stagePatchSchema = z.object({
  kind: z.literal("stage"),
  stageId: z.string().min(1),
  status: z.enum(["pending", "in_progress", "done", "skipped"]).optional(),
  skipReason: z.string().max(400).optional().nullable(),
  notes: z.string().max(4000).optional(),
  checklist: z
    .array(z.object({ id: z.string(), label: z.string(), done: z.boolean() }))
    .optional(),
});

const requirementCreateSchema = z.object({
  kind: z.literal("requirement"),
  category: z.enum(["size", "weight", "runtime", "budget", "environment", "quantity", "other"]),
  label: z.string().min(1).max(120),
  targetValue: z.string().min(1).max(80),
  unit: z.string().max(24).optional().default(""),
  notes: z.string().max(400).optional().default(""),
});

const riskCreateSchema = z.object({
  kind: z.literal("risk"),
  title: z.string().min(2).max(160),
  likelihood: z.enum(["low", "medium", "high"]),
  impact: z.enum(["low", "medium", "high"]),
  mitigation: z.string().max(600).optional().default(""),
  pocPlan: z.string().max(600).optional().default(""),
});

const lessonCreateSchema = z.object({
  kind: z.literal("lesson"),
  title: z.string().min(2).max(160),
  whatHappened: z.string().min(2).max(2000),
  nextTime: z.string().max(2000).optional().default(""),
  tags: z.array(z.string().max(32)).max(8).optional().default([]),
});

const versionCreateSchema = z.object({
  kind: z.literal("version"),
  label: z.string().min(1).max(80),
  bom: z
    .array(
      z.object({
        key: z.string(),
        name: z.string(),
        qty: z.number().int().min(1),
        role: z.string().nullable().optional(),
      })
    )
    .default([]),
  connections: z
    .array(
      z.object({
        key: z.string(),
        fromPart: z.string(),
        fromPin: z.string(),
        toPart: z.string(),
        toPin: z.string(),
        role: z.string().nullable().optional(),
      })
    )
    .default([]),
});

const deleteSchema = z.object({
  kind: z.enum(["requirement", "risk", "lesson", "connection", "test"]),
  itemId: z.string().min(1),
});

const testCreateSchema = z.object({
  kind: z.literal("test"),
  name: z.string().min(1).max(160),
  target: z.string().min(1).max(120),
  measured: z.string().max(120).optional().default(""),
  versionLabel: z.string().max(60).optional().default("v1"),
  status: z.enum(["pending", "pass", "fail"]).default("pending"),
});

const debugLogSchema = z.object({
  kind: z.literal("debug_log"),
  symptom: z.string().min(1).max(80),
  stepId: z.string().min(1).max(40),
  answer: z.enum(["yes", "no"]),
  note: z.string().max(400).optional().default(""),
});

const connectionCreateSchema = z.object({
  kind: z.literal("connection"),
  fromPart: z.string().min(1).max(120),
  fromPin: z.string().min(1).max(40),
  toPart: z.string().min(1).max(120),
  toPin: z.string().min(1).max(40),
  role: z.enum(["power", "ground", "signal", "i2c", "spi", "uart", "pwm", "other"]),
  railVoltageV: z.number().nullable().optional(),
});

async function requireOwnedProject(projectId: string, userId: string) {
  const db = getAdminDb();
  const ref = db.collection("projects").doc(projectId);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.user_id !== userId) {
    return null;
  }
  return { db, ref };
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const owned = await requireOwnedProject(id, user.id);
  if (!owned) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const parsed = stagePatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid stage update" }, { status: 400 });
  }

  const { stageId, status, skipReason, notes, checklist } = parsed.data;
  if (status === "skipped" && (!skipReason || skipReason.trim().length < 2)) {
    return NextResponse.json(
      { error: "Provide a short reason when skipping a stage." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const patch: Record<string, unknown> = {};
  if (status !== undefined) {
    patch.status = status;
    patch.doneAt = status === "done" ? nowIso : null;
  }
  if (skipReason !== undefined) patch.skipReason = skipReason;
  if (notes !== undefined) patch.notes = notes;
  if (checklist !== undefined) patch.checklist = checklist;

  const stageRef = owned.ref.collection("stages").doc(stageId);
  await stageRef.set(patch, { merge: true });
  await owned.ref.update({ updated_at: nowIso });

  const updated = (await stageRef.get()).data();
  return NextResponse.json({ stage: updated });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const owned = await requireOwnedProject(id, user.id);
  if (!owned) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const nowIso = new Date().toISOString();

  if (body?.kind === "requirement") {
    const parsed = requirementCreateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid requirement" }, { status: 400 });
    const docRef = owned.ref.collection("requirements").doc();
    const record = { id: docRef.id, ...parsed.data, createdAt: nowIso };
    await docRef.set(record);
    await owned.ref.update({ updated_at: nowIso });
    return NextResponse.json({ item: record }, { status: 201 });
  }

  if (body?.kind === "risk") {
    const parsed = riskCreateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid risk" }, { status: 400 });
    const docRef = owned.ref.collection("risks").doc();
    const record = { id: docRef.id, ...parsed.data, status: "open", createdAt: nowIso };
    await docRef.set(record);
    await owned.ref.update({ updated_at: nowIso });
    return NextResponse.json({ item: record }, { status: 201 });
  }

  if (body?.kind === "lesson") {
    const parsed = lessonCreateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid lesson" }, { status: 400 });
    const docRef = owned.ref.collection("lessons").doc();
    const record = { id: docRef.id, ...parsed.data, createdAt: nowIso };
    await docRef.set(record);
    await owned.ref.update({ updated_at: nowIso });
    return NextResponse.json({ item: record }, { status: 201 });
  }

  if (body?.kind === "version") {
    const parsed = versionCreateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid version snapshot" }, { status: 400 });
    const docRef = owned.ref.collection("versions").doc();
    const record = {
      id: docRef.id,
      label: parsed.data.label,
      bom: parsed.data.bom,
      connections: parsed.data.connections,
      createdAt: nowIso,
    };
    await docRef.set(record);
    await owned.ref.update({ updated_at: nowIso });
    return NextResponse.json({ item: record }, { status: 201 });
  }

  if (body?.kind === "connection") {
    const parsed = connectionCreateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid connection" }, { status: 400 });
    const docRef = owned.ref.collection("connections").doc();
    const record = { id: docRef.id, ...parsed.data, createdAt: nowIso };
    await docRef.set(record);
    await owned.ref.update({ updated_at: nowIso });
    return NextResponse.json({ item: record }, { status: 201 });
  }

  if (body?.kind === "test") {
    const parsed = testCreateSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid test" }, { status: 400 });
    const docRef = owned.ref.collection("tests").doc();
    const record = { id: docRef.id, ...parsed.data, createdAt: nowIso };
    await docRef.set(record);
    await owned.ref.update({ updated_at: nowIso });
    return NextResponse.json({ item: record }, { status: 201 });
  }

  if (body?.kind === "debug_log") {
    const parsed = debugLogSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Invalid debug log" }, { status: 400 });
    const docRef = owned.ref.collection("events").doc();
    const record = {
      id: docRef.id,
      type: "debug_check",
      summary: `${parsed.data.symptom} [${parsed.data.stepId}]: ${parsed.data.answer.toUpperCase()}`,
      ...parsed.data,
      createdAt: nowIso,
    };
    await docRef.set(record);
    return NextResponse.json({ item: record }, { status: 201 });
  }

  return NextResponse.json({ error: "Unsupported kind" }, { status: 400 });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const owned = await requireOwnedProject(id, user.id);
  if (!owned) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await request.json().catch(() => null);
  const parsed = deleteSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid delete payload" }, { status: 400 });

  const colMap = {
    requirement: "requirements",
    risk: "risks",
    lesson: "lessons",
    connection: "connections",
    test: "tests",
  } as const;

  await owned.ref.collection(colMap[parsed.data.kind]).doc(parsed.data.itemId).delete();
  return NextResponse.json({ deleted: true });
}
