import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const addressSchema = z.object({
  name: z.string().min(2).max(100),
  line1: z.string().min(3).max(200),
  line2: z.string().max(200).optional().nullable(),
  city: z.string().min(2).max(80),
  state: z.string().min(2).max(80),
  pincode: z.string().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit Indian pincode"),
  phone: z.string().regex(/^[6-9][0-9]{9}$/, "Enter a valid 10-digit Indian mobile number"),
  is_default: z.boolean().optional().default(false),
});

export async function GET() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminDb();
  const snap = await db.collection("addresses").where("user_id", "==", user.id).get();
  const addresses = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ addresses });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = addressSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid address" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  if (parsed.data.is_default) {
    const existing = await db.collection("addresses").where("user_id", "==", user.id).get();
    const batch = db.batch();
    existing.docs.forEach((d) => batch.update(d.ref, { is_default: false }));
    await batch.commit();
  }

  const ref = db.collection("addresses").doc();
  const docData = {
    id: ref.id,
    user_id: user.id,
    ...parsed.data,
    line2: parsed.data.line2 ?? null,
    created_at: new Date().toISOString(),
  };
  await ref.set(docData);
  return NextResponse.json({ address: docData }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Address ID required" }, { status: 400 });

  const db = getAdminDb();
  const ref = db.collection("addresses").doc(id);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  await ref.delete();
  return NextResponse.json({ deleted: true });
}
