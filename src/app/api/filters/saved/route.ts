import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const saveFilterSchema = z.object({
  name: z.string().min(2).max(80),
  queryString: z.string().max(500),
  path: z.string().max(120).default("/categories"),
});

export async function GET() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminDb();
  const snap = await db
    .collection("saved_filters")
    .where("user_id", "==", user.id)
    .get();
  const presets = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ presets });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Sign in to save filter presets" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = saveFilterSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid preset data" }, { status: 400 });
  }

  const db = getAdminDb();
  const ref = db.collection("saved_filters").doc();
  const doc = {
    id: ref.id,
    user_id: user.id,
    ...parsed.data,
    created_at: new Date().toISOString(),
  };
  await ref.set(doc);
  return NextResponse.json({ preset: doc }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = getAdminDb();
  const ref = db.collection("saved_filters").doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await ref.delete();
  return NextResponse.json({ deleted: true });
}
