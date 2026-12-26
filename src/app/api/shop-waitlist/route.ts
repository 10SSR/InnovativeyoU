import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/lib/firebase/admin";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

const waitlistSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(200),
  productIds: z.array(z.string().trim().min(1).max(160)).max(100).optional().default([]),
  categories: z.array(z.string().trim().min(1).max(100)).max(30).optional().default([]),
  note: z.string().trim().max(500).optional().default(""),
  source: z.string().trim().max(80).optional().default("shop"),
});

function hashIp(ip: string): string {
  return crypto.createHash("sha256").update(ip || "unknown").digest("hex").slice(0, 24);
}

function makeEmailDocId(email: string): string {
  return crypto.createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 32);
}

export async function POST(request: Request) {
  const ipHash = hashIp(getClientIp(request));
  const allowed = await checkRateLimit(`shop-waitlist:${ipHash}`, 10, 600);
  if (!allowed) {
    return NextResponse.json(
      { error: "rate_limited", message: "Too many requests. Please try again in a few minutes." },
      { status: 429 }
    );
  }

  const body = await request.json().catch(() => null);
  const { user } = await getCurrentUserAndProfile().catch(() => ({ user: null }));

  const rawEmail =
    typeof body?.email === "string" && body.email.trim().length > 0
      ? body.email
      : (user?.email ?? "");

  const parsed = waitlistSchema.safeParse({
    ...body,
    email: rawEmail,
  });

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "invalid_email",
        message: parsed.error.issues[0]?.message ?? "Please enter a valid email address.",
      },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const docId = makeEmailDocId(normalizedEmail);
  const nowIso = new Date().toISOString();

  const db = getAdminDb();
  const ref = db.collection("shopWaitlist").doc(docId);
  const existing = await ref.get();

  if (existing.exists) {
    const prev = existing.data() ?? {};
    const mergedProducts = Array.from(
      new Set([...(Array.isArray(prev.productIds) ? prev.productIds : []), ...parsed.data.productIds])
    ).slice(0, 200);
    const mergedCategories = Array.from(
      new Set([...(Array.isArray(prev.categories) ? prev.categories : []), ...parsed.data.categories])
    ).slice(0, 50);

    await ref.set(
      {
        email: normalizedEmail,
        uid: user?.id ?? prev.uid ?? null,
        productIds: mergedProducts,
        categories: mergedCategories,
        note: parsed.data.note || prev.note || "",
        source: parsed.data.source || prev.source || "shop",
        updatedAt: nowIso,
      },
      { merge: true }
    );

    return NextResponse.json({
      ok: true,
      duplicate: true,
      id: docId,
      unsubscribeToken: docId,
      message: "You're already on the list. We updated your preferences and will email you once when the shop opens.",
    });
  }

  await ref.set({
    email: normalizedEmail,
    uid: user?.id ?? null,
    productIds: Array.from(new Set(parsed.data.productIds)),
    categories: Array.from(new Set(parsed.data.categories)),
    note: parsed.data.note,
    source: parsed.data.source,
    ipHash,
    createdAt: nowIso,
    updatedAt: nowIso,
  });

  return NextResponse.json({
    ok: true,
    duplicate: false,
    id: docId,
    unsubscribeToken: docId,
    message: "We will email you once when the shop opens.",
  });
}

export async function DELETE(request: Request) {
  const ipHash = hashIp(getClientIp(request));
  const allowed = await checkRateLimit(`shop-waitlist-del:${ipHash}`, 10, 600);
  if (!allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const url = new URL(request.url);
  const token = url.searchParams.get("token");
  const emailParam = url.searchParams.get("email");
  const { user } = await getCurrentUserAndProfile().catch(() => ({ user: null }));

  let docId: string | null = null;
  if (token && /^[a-f0-9]{32}$/.test(token)) {
    docId = token;
  } else if (emailParam && user?.email && emailParam.toLowerCase() === user.email.toLowerCase()) {
    docId = makeEmailDocId(user.email);
  } else if (user?.email) {
    docId = makeEmailDocId(user.email);
  }

  if (!docId) {
    return NextResponse.json({ error: "Missing unsubscribe token or matching account" }, { status: 400 });
  }

  const db = getAdminDb();
  await db.collection("shopWaitlist").doc(docId).delete();
  return NextResponse.json({
    ok: true,
    message: "Your email has been removed from the shop launch waitlist.",
  });
}
