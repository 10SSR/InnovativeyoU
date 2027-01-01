import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/lib/firebase/admin";
import { sendContactNotificationEmail } from "@/lib/email/resend";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const contactSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  subject: z.string().min(3).max(160),
  message: z.string().min(10).max(3000),
});

export async function POST(request: Request) {
  const ip = getClientIp(request);
  if (!(await checkRateLimit(`contact:${ip}`, 5, 300))) {
    return NextResponse.json({ error: "Too many messages. Please try again later." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = contactSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid contact form" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  await db.collection("contact_messages").add({
    ...parsed.data,
    status: "new",
    created_at: new Date().toISOString(),
  });

  await sendContactNotificationEmail(parsed.data);

  return NextResponse.json({ sent: true }, { status: 201 });
}
