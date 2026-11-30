import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const patchSchema = z.object({
  id: z.string().min(1),
  status: z
    .enum(["pending", "confirmed", "packed", "shipped", "delivered", "cancelled", "refunded"])
    .optional(),
  tracking_number: z.string().max(100).optional().nullable(),
  refund_note: z.string().max(500).optional().nullable(),
});

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const snap = await db.collection("orders").orderBy("created_at", "desc").limit(100).get();
  const orders = snap.docs.map((d) => ({
    id: d.id,
    ...d.data(),
    profiles: { email: d.data().user_email ?? null, full_name: null },
  }));
  return NextResponse.json({ orders });
}

export async function PATCH(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid order update" }, { status: 400 });

  const { id, ...updates } = parsed.data;
  const db = getAdminDb();
  const ref = db.collection("orders").doc(id);
  const nowIso = new Date().toISOString();
  await ref.update({ ...updates, updated_at: nowIso });
  const updated = (await ref.get()).data();

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "update_order",
    entity: "orders",
    entity_id: id,
    diff: updates,
    created_at: nowIso,
  });

  return NextResponse.json({ order: { id, ...updated } });
}
