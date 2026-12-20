import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { checkColorContrast } from "@/lib/workspace/customizer/contrast";

const layoutSaveSchema = z.object({
  id: z.string().min(1).max(64),
  name: z.string().min(1).max(80),
  projectId: z.string().nullable().optional().default(null),
  mode: z.enum(["grid", "free", "focus"]),
  locked: z.boolean(),
  gridSize: z.number().int().min(4).max(64),
  focusedWidgetId: z.string().nullable().optional().default(null),
  widgets: z.array(z.record(z.string(), z.unknown())).max(60),
  style: z.record(z.string(), z.unknown()),
});

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminDb();
  const snap = await db
    .collection("users")
    .doc(user.id)
    .collection("workspaceLayouts")
    .get();

  const layouts = snap.docs
    .map((d) => ({ id: d.id, ...(d.data() as { updatedAt?: string }) }))
    .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));

  return NextResponse.json({ layouts });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = layoutSaveSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid layout payload" },
      { status: 400 }
    );
  }

  const textColor = parsed.data.style.textColor;
  const panelBgColor = parsed.data.style.panelBgColor;
  if (typeof textColor === "string" && typeof panelBgColor === "string") {
    const contrast = checkColorContrast(textColor, panelBgColor);
    if (!contrast.allowed) {
      return NextResponse.json(
        { error: contrast.warning ?? "Color contrast below 3:1 is not allowed." },
        { status: 400 }
      );
    }
  }

  const db = getAdminDb();
  const nowIso = new Date().toISOString();
  const record = {
    ...parsed.data,
    updatedAt: nowIso,
  };

  await db
    .collection("users")
    .doc(user.id)
    .collection("workspaceLayouts")
    .doc(parsed.data.id)
    .set(record, { merge: true });

  return NextResponse.json({ layout: record });
}

export async function DELETE(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id")?.trim();
  if (!id || id === "default") {
    return NextResponse.json({ error: "Cannot delete default layout" }, { status: 400 });
  }

  const db = getAdminDb();
  await db
    .collection("users")
    .doc(user.id)
    .collection("workspaceLayouts")
    .doc(id)
    .delete();

  return NextResponse.json({ deleted: true });
}
