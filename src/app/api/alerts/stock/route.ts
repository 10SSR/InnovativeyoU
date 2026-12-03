import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const alertSchema = z.object({
  productId: z.string().min(1),
  productName: z.string().min(1).max(200),
  alertType: z.enum(["back_in_stock", "price_drop"]),
  targetPricePaise: z.number().int().positive().optional(),
});

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Sign in to set alerts" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = alertSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid alert payload" }, { status: 400 });
  }

  const db = getAdminDb();
  const ref = db.collection("stock_alerts").doc();
  const doc = {
    id: ref.id,
    user_id: user.id,
    email: user.email ?? null,
    ...parsed.data,
    status: "active",
    created_at: new Date().toISOString(),
  };
  await ref.set(doc);

  const emailConfigured = Boolean(process.env.RESEND_API_KEY);
  return NextResponse.json({
    alert: doc,
    emailConfigured,
    message: emailConfigured
      ? "Alert saved! You will receive an email when triggered."
      : "Alert saved to your account (email sending is not configured).",
  });
}
