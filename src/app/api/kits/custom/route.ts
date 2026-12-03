import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const customKitSchema = z.object({
  name: z.string().min(2).max(120),
  projectType: z.string().min(2).max(60),
  sizeClass: z.enum(["micro", "small", "medium", "large", "any"]).default("small"),
  items: z
    .array(
      z.object({
        slotId: z.string().min(1).max(60),
        productId: z.string().min(1).max(120),
        quantity: z.number().int().min(1).max(20),
      })
    )
    .min(1),
});

export async function GET() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminDb();
  const snap = await db
    .collection("custom_kits")
    .where("user_id", "==", user.id)
    .get();

  const customKits = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) =>
      String((b as { updated_at?: string }).updated_at ?? "").localeCompare(
        String((a as { updated_at?: string }).updated_at ?? "")
      )
    );

  return NextResponse.json({ customKits });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Sign in to save custom kits" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = customKitSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid custom kit" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const ref = db.collection("custom_kits").doc();
  const nowIso = new Date().toISOString();
  const doc = {
    id: ref.id,
    user_id: user.id,
    ...parsed.data,
    is_private: true,
    created_at: nowIso,
    updated_at: nowIso,
  };
  await ref.set(doc);

  return NextResponse.json({ customKit: doc }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = getAdminDb();
  const ref = db.collection("custom_kits").doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await ref.delete();
  return NextResponse.json({ deleted: true });
}
