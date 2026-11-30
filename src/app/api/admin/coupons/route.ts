import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const couponSchema = z.object({
  code: z.string().min(2).max(40),
  discount_type: z.enum(["percent", "flat_paise"]),
  discount_value: z.number().int().min(1),
  min_order_paise: z.number().int().min(0).default(0),
  max_discount_paise: z.number().int().min(0).optional().nullable(),
});

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const snap = await db.collection("coupons").get();
  return NextResponse.json({ coupons: snap.docs.map((d) => ({ id: d.id, ...d.data() })) });
}

export async function POST(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = couponSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid coupon" }, { status: 400 });

  const code = parsed.data.code.trim().toUpperCase();
  const db = getAdminDb();
  const coupon = {
    id: code,
    ...parsed.data,
    code,
    is_active: true,
    used_count: 0,
    created_at: new Date().toISOString(),
  };
  await db.collection("coupons").doc(code).set(coupon);
  return NextResponse.json({ coupon }, { status: 201 });
}

export async function DELETE(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = getAdminDb();
  await db.collection("coupons").doc(id).delete();
  return NextResponse.json({ deleted: true });
}
