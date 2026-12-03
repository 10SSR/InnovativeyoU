import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const quoteSchema = z.object({
  organization: z.string().min(2).max(160),
  contactName: z.string().min(2).max(120),
  email: z.string().email(),
  phone: z.string().min(8).max(20).optional(),
  productOrKit: z.string().min(2).max(200),
  quantity: z.number().int().min(5).max(5000),
  notes: z.string().max(1000).optional(),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`bulk-quote:${ip}`, 10, 60))) {
    return NextResponse.json({ error: "Too many quote requests" }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = quoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid quote request" },
      { status: 400 }
    );
  }

  if (isFirebaseAdminConfigured()) {
    const db = getAdminDb();
    await db.collection("bulk_quotes").add({
      ...parsed.data,
      status: "pending",
      created_at: new Date().toISOString(),
    });
  }

  return NextResponse.json({
    ok: true,
    emailConfigured: Boolean(process.env.RESEND_API_KEY),
    message: "Bulk quote request saved! Our team will respond within 1 business day.",
  });
}
