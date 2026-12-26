import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRazorpayPaymentSignature } from "@/lib/payments/razorpay";
import { sendOrderConfirmationEmail } from "@/lib/email/resend";
import { formatINR } from "@/lib/utils/format";
import { requireShopLiveResponse } from "@/lib/shop-mode.server";

const verifySchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
});

export async function confirmOrderPaymentTransaction(
  orderId: string,
  razorpayPaymentId: string
): Promise<{ ok: boolean; orderNumber?: string; totalPaise?: number; error?: string }> {
  const db = getAdminDb();
  const orderRef = db.collection("orders").doc(orderId);

  return db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) return { ok: false, error: "Order not found" };
    const order = orderSnap.data()!;

    if (order.payment_status === "paid") {
      return { ok: true, orderNumber: order.order_number, totalPaise: order.total_paise };
    }

    const items = (order.order_items ?? []) as { product_id: string; quantity: number }[];
    const qtyByProduct = new Map<string, number>();
    for (const item of items) {
      qtyByProduct.set(item.product_id, (qtyByProduct.get(item.product_id) ?? 0) + item.quantity);
    }
    const uniqueProductIds = Array.from(qtyByProduct.keys());
    const prodRefs = uniqueProductIds.map((pid) => db.collection("products").doc(pid));
    const prodSnaps = await Promise.all(prodRefs.map((r) => tx.get(r)));

    for (let i = 0; i < uniqueProductIds.length; i++) {
      const pid = uniqueProductIds[i]!;
      const neededQty = qtyByProduct.get(pid) ?? 0;
      const pSnap = prodSnaps[i]!;
      if (!pSnap.exists) throw new Error(`Product ${pid} missing`);
      const currentStock = Number(pSnap.data()?.stock_qty ?? 0);
      if (currentStock < neededQty) {
        throw new Error(`Insufficient stock for ${pSnap.data()?.name}`);
      }
      tx.update(prodRefs[i]!, { stock_qty: currentStock - neededQty });
    }

    tx.update(orderRef, {
      payment_status: "paid",
      status: "confirmed",
      razorpay_payment_id: razorpayPaymentId,
      updated_at: new Date().toISOString(),
    });

    return { ok: true, orderNumber: order.order_number, totalPaise: order.total_paise };
  });
}

export async function POST(request: Request) {
  const blocked = await requireShopLiveResponse();
  if (blocked) return blocked;

  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid verification payload" }, { status: 400 });
  }

  const valid = verifyRazorpayPaymentSignature({
    razorpayOrderId: parsed.data.razorpayOrderId,
    razorpayPaymentId: parsed.data.razorpayPaymentId,
    razorpaySignature: parsed.data.razorpaySignature,
  });

  if (!valid) {
    return NextResponse.json({ error: "Invalid payment signature" }, { status: 400 });
  }

  const db = getAdminDb();
  const snap = await db.collection("orders").doc(parsed.data.orderId).get();
  const order = snap.exists ? snap.data() : null;

  if (!order || order.user_id !== user.id || order.razorpay_order_id !== parsed.data.razorpayOrderId) {
    return NextResponse.json({ error: "Order mismatch" }, { status: 404 });
  }

  try {
    const res = await confirmOrderPaymentTransaction(
      parsed.data.orderId,
      parsed.data.razorpayPaymentId
    );
    if (!res.ok) {
      return NextResponse.json({ error: res.error }, { status: 400 });
    }

    if (user.email && res.orderNumber && res.totalPaise !== undefined) {
      await sendOrderConfirmationEmail({
        to: user.email,
        orderNumber: res.orderNumber,
        totalInr: formatINR(res.totalPaise),
      });
    }

    return NextResponse.json({
      verified: true,
      orderId: parsed.data.orderId,
      orderNumber: res.orderNumber,
    });
  } catch (err) {
    console.error("Order confirmation error:", err);
    return NextResponse.json(
      { error: "Order confirmation failed due to stock constraints" },
      { status: 409 }
    );
  }
}
