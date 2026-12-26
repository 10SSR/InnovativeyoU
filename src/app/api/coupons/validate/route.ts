import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireShopLiveResponse } from "@/lib/shop-mode.server";

const schema = z.object({
  code: z.string().min(2).max(40),
  subtotalPaise: z.number().int().min(0),
});

export async function POST(request: Request) {
  const blocked = await requireShopLiveResponse();
  if (blocked) return blocked;

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid coupon request" }, { status: 400 });
  }

  const db = getAdminDb();
  const code = parsed.data.code.trim().toUpperCase();
  const snap = await db.collection("coupons").doc(code).get();
  const coupon = snap.exists ? snap.data() : null;

  if (!coupon || !coupon.is_active) {
    return NextResponse.json({ error: "Coupon not found or inactive" }, { status: 404 });
  }

  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    return NextResponse.json({ error: "Coupon has expired" }, { status: 400 });
  }

  if (coupon.usage_limit != null && (coupon.used_count ?? 0) >= coupon.usage_limit) {
    return NextResponse.json({ error: "Coupon usage limit reached" }, { status: 400 });
  }

  if (parsed.data.subtotalPaise < coupon.min_order_paise) {
    return NextResponse.json(
      {
        error: `Minimum order of ₹${(coupon.min_order_paise / 100).toFixed(0)} required for this coupon`,
      },
      { status: 400 }
    );
  }

  let discountPaise =
    coupon.discount_type === "percent"
      ? Math.round((parsed.data.subtotalPaise * coupon.discount_value) / 100)
      : coupon.discount_value;

  if (coupon.max_discount_paise != null) {
    discountPaise = Math.min(discountPaise, coupon.max_discount_paise);
  }
  discountPaise = Math.min(discountPaise, parsed.data.subtotalPaise);

  return NextResponse.json({
    code: coupon.code,
    discountPaise,
  });
}
