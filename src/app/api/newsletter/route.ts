import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/lib/firebase/admin";

const schema = z.object({
  email: z.string().email("Please enter a valid email address"),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid email" },
      { status: 400 }
    );
  }

  try {
    const db = getAdminDb();
    const email = parsed.data.email.toLowerCase();
    await db.collection("newsletter_subscribers").doc(email).set(
      { email, created_at: new Date().toISOString() },
      { merge: true }
    );
    return NextResponse.json({ subscribed: true });
  } catch {
    return NextResponse.json({ error: "Could not subscribe right now" }, { status: 500 });
  }
}
