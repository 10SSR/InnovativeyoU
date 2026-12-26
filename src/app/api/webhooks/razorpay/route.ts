import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import { verifyRazorpayWebhookSignature } from "@/lib/payments/razorpay";
import { confirmOrderPaymentTransaction } from "@/app/api/checkout/verify/route";
import { requireShopLiveResponse } from "@/lib/shop-mode.server";

export async function POST(request: Request) {
  const blocked = await requireShopLiveResponse();
  if (blocked) return blocked;

  const rawBody = await request.text();
  const signature = request.headers.get("x-razorpay-signature");

  if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let event: {
    event?: string;
    payload?: {
      payment?: { entity?: { id?: string; order_id?: string } };
    };
  };

  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Malformed JSON" }, { status: 400 });
  }

  const paymentEntity = event.payload?.payment?.entity;
  const rzpOrderId = paymentEntity?.order_id;
  const rzpPaymentId = paymentEntity?.id;
  if (!rzpOrderId) return NextResponse.json({ received: true });

  const db = getAdminDb();
  const snap = await db
    .collection("orders")
    .where("razorpay_order_id", "==", rzpOrderId)
    .limit(1)
    .get();
  if (snap.empty) return NextResponse.json({ received: true });

  const orderDoc = snap.docs[0]!;
  if ((event.event === "payment.captured" || event.event === "order.paid") && rzpPaymentId) {
    await confirmOrderPaymentTransaction(orderDoc.id, rzpPaymentId).catch((err) => {
      console.error("Webhook stock confirm error:", err);
    });
  } else if (event.event === "payment.failed") {
    if (orderDoc.data().payment_status !== "paid") {
      await orderDoc.ref.update({ payment_status: "failed", updated_at: new Date().toISOString() });
    }
  }

  return NextResponse.json({ received: true });
}
