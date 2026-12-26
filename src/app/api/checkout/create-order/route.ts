import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { getRazorpayClient } from "@/lib/payments/razorpay";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { requireShopLiveResponse } from "@/lib/shop-mode.server";
import { isPriceVerified } from "@/lib/shop-mode";

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().min(1).max(50),
        kitId: z.string().max(120).optional().nullable(),
        kitGroupId: z.string().max(120).optional().nullable(),
        kitName: z.string().max(200).optional().nullable(),
      })
    )
    .min(1),
  address: z.object({
    name: z.string().min(2).max(100),
    line1: z.string().min(3).max(200),
    line2: z.string().max(200).optional().nullable(),
    city: z.string().min(2).max(80),
    state: z.string().min(2).max(80),
    pincode: z.string().regex(/^[1-9][0-9]{5}$/),
    phone: z.string().regex(/^[6-9][0-9]{9}$/),
  }),
  couponCode: z.string().max(40).optional().nullable(),
  paymentMethod: z.enum(["razorpay", "cod"]).default("razorpay"),
});

export async function POST(request: Request) {
  const blocked = await requireShopLiveResponse();
  if (blocked) return blocked;

  const ip = getClientIp(request);
  if (!(await checkRateLimit(`checkout:${ip}`, 15, 60))) {
    return NextResponse.json({ error: "Too many checkout attempts" }, { status: 429 });
  }

  const { user } = await getCurrentUserAndProfile();
  if (!user) {
    return NextResponse.json({ error: "Please sign in to checkout" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid checkout payload" },
      { status: 400 }
    );
  }

  if (parsed.data.paymentMethod === "cod" && process.env.NEXT_PUBLIC_ENABLE_COD !== "true") {
    return NextResponse.json({ error: "Cash on Delivery is currently disabled" }, { status: 400 });
  }

  const db = getAdminDb();
  const uniqueKitIds = Array.from(
    new Set(parsed.data.items.map((i) => i.kitId).filter((x): x is string => Boolean(x)))
  );
  const [productDocs, kitDocs] = await Promise.all([
    Promise.all(parsed.data.items.map((i) => db.collection("products").doc(i.productId).get())),
    Promise.all(uniqueKitIds.map((kid) => db.collection("kits").doc(kid).get())),
  ]);

  // Verify which kitGroupIds qualify for their kit's bundle discount server-side
  const kitById = new Map(
    kitDocs.filter((d) => d.exists).map((d) => [d.id, d.data()!])
  );
  const groupProductIds = new Map<string, Set<string>>();
  for (const item of parsed.data.items) {
    if (item.kitGroupId) {
      const set = groupProductIds.get(item.kitGroupId) ?? new Set<string>();
      set.add(item.productId);
      groupProductIds.set(item.kitGroupId, set);
    }
  }
  const verifiedGroupDiscount = new Map<string, number>();
  for (const [groupId, presentIds] of groupProductIds.entries()) {
    const sampleItem = parsed.data.items.find((i) => i.kitGroupId === groupId);
    const kit = sampleItem?.kitId ? kitById.get(sampleItem.kitId) : undefined;
    if (kit && kit.is_active && Number(kit.discount_percent ?? 0) > 0) {
      const kitItems = (kit.items ?? []) as { product_id: string; is_optional?: boolean }[];
      const requiredIds = kitItems.filter((ki) => !ki.is_optional).map((ki) => ki.product_id);
      const allRequiredPresent = requiredIds.every((id) => presentIds.has(id));
      if (allRequiredPresent) {
        verifiedGroupDiscount.set(groupId, Number(kit.discount_percent));
      }
    }
  }

  let subtotalPaise = 0;
  let gstPaise = 0;
  const orderItemsPayload: {
    product_id: string;
    name_snapshot: string;
    sku_snapshot: string;
    price_paise_snapshot: number;
    gst_rate_snapshot: number;
    quantity: number;
    kit_id?: string | null;
    kit_group_id?: string | null;
    kit_name?: string | null;
  }[] = [];

  for (let idx = 0; idx < parsed.data.items.length; idx++) {
    const reqItem = parsed.data.items[idx]!;
    const doc = productDocs[idx];
    if (!doc || !doc.exists) {
      return NextResponse.json({ error: "One or more products are unavailable" }, { status: 400 });
    }
    const prod = doc.data()!;
    if (!prod.is_active) {
      return NextResponse.json({ error: `${prod.name} is no longer available` }, { status: 400 });
    }
    if (!isPriceVerified(prod)) {
      return NextResponse.json(
        {
          error: "price_unverified",
          message: `${prod.name} does not have a verified price yet and cannot be purchased.`,
        },
        { status: 403 }
      );
    }
    if ((prod.stock_qty ?? 0) < reqItem.quantity) {
      return NextResponse.json(
        { error: `Insufficient stock for ${prod.name} (only ${prod.stock_qty} left)` },
        { status: 409 }
      );
    }

    const baseUnitPaise = Number(prod.price_paise);
    const kitDisc = reqItem.kitGroupId ? (verifiedGroupDiscount.get(reqItem.kitGroupId) ?? 0) : 0;
    const effectiveUnitPaise =
      kitDisc > 0 ? Math.round(baseUnitPaise * (1 - kitDisc / 100)) : baseUnitPaise;

    const lineTotal = effectiveUnitPaise * reqItem.quantity;
    const gstRate = Number(prod.gst_rate ?? 18);
    subtotalPaise += lineTotal;
    gstPaise += lineTotal - Math.round(lineTotal / (1 + gstRate / 100));
    orderItemsPayload.push({
      product_id: doc.id,
      name_snapshot: prod.name,
      sku_snapshot: prod.sku,
      price_paise_snapshot: effectiveUnitPaise,
      gst_rate_snapshot: gstRate,
      quantity: reqItem.quantity,
      kit_id: reqItem.kitId ?? null,
      kit_group_id: reqItem.kitGroupId ?? null,
      kit_name: reqItem.kitName ?? null,
    });
  }

  let discountPaise = 0;
  let appliedCouponCode: string | null = null;
  if (parsed.data.couponCode) {
    const code = parsed.data.couponCode.trim().toUpperCase();
    const couponSnap = await db.collection("coupons").doc(code).get();
    const coupon = couponSnap.exists ? couponSnap.data() : null;
    if (coupon && coupon.is_active && subtotalPaise >= coupon.min_order_paise) {
      discountPaise =
        coupon.discount_type === "percent"
          ? Math.round((subtotalPaise * coupon.discount_value) / 100)
          : coupon.discount_value;
      if (coupon.max_discount_paise != null) {
        discountPaise = Math.min(discountPaise, coupon.max_discount_paise);
      }
      discountPaise = Math.min(discountPaise, subtotalPaise);
      appliedCouponCode = coupon.code;
    }
  }

  const afterDiscount = Math.max(0, subtotalPaise - discountPaise);
  const shippingPaise = afterDiscount >= 149900 ? 0 : 7900;
  const totalPaise = afterDiscount + shippingPaise;
  const orderNumber = `IYOU-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 900)}`;

  let razorpayOrderId: string | null = null;
  if (parsed.data.paymentMethod === "razorpay") {
    try {
      const rzp = getRazorpayClient();
      const rzpOrder = await rzp.orders.create({
        amount: totalPaise,
        currency: "INR",
        receipt: orderNumber,
      });
      razorpayOrderId = rzpOrder.id;
    } catch (err) {
      console.error("Razorpay order creation failed:", err);
      return NextResponse.json(
        { error: "Payment gateway initialization failed. Check Razorpay credentials." },
        { status: 502 }
      );
    }
  }

  const orderRef = db.collection("orders").doc();
  const nowIso = new Date().toISOString();
  await orderRef.set({
    id: orderRef.id,
    order_number: orderNumber,
    user_id: user.id,
    user_email: user.email ?? null,
    status: "pending",
    subtotal_paise: subtotalPaise,
    discount_paise: discountPaise,
    gst_paise: gstPaise,
    shipping_paise: shippingPaise,
    total_paise: totalPaise,
    coupon_code: appliedCouponCode,
    shipping_address: parsed.data.address,
    order_items: orderItemsPayload,
    razorpay_order_id: razorpayOrderId,
    razorpay_payment_id: null,
    payment_method: parsed.data.paymentMethod,
    payment_status: "pending",
    tracking_number: null,
    created_at: nowIso,
    updated_at: nowIso,
  });

  return NextResponse.json({
    orderId: orderRef.id,
    orderNumber,
    razorpayOrderId,
    amountPaise: totalPaise,
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID,
  });
}
