import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const notifySchema = z.object({
  email: z.string().trim().email().max(200),
  productId: z.string().trim().min(1).max(120),
  sku: z.string().trim().min(1).max(80).optional(),
  productName: z.string().trim().min(1).max(200).optional(),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  const allowed = await checkRateLimit(`stock-notify:${ip}`, 10, 60);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many notification requests. Please try again shortly." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const parsed = notifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Please enter a valid email address" },
      { status: 400 }
    );
  }

  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const email = parsed.data.email.toLowerCase();
  const db = getAdminDb();
  const docId = `${parsed.data.productId}__${Buffer.from(email).toString("base64url").slice(0, 64)}`;

  await db
    .collection("stock_notifications")
    .doc(docId)
    .set(
      {
        product_id: parsed.data.productId,
        sku: parsed.data.sku ?? parsed.data.productId,
        product_name: parsed.data.productName ?? "",
        email,
        status: "pending",
        created_at: new Date().toISOString(),
      },
      { merge: true }
    );

  return NextResponse.json({
    ok: true,
    message: "You will be notified when this item is in stock.",
  });
}
