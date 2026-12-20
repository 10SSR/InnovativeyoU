import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export async function GET() {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ requests: [] });
  }

  const db = getAdminDb();
  const snap = await db
    .collection("custom_requests")
    .orderBy("createdAt", "desc")
    .limit(100)
    .get();

  return NextResponse.json({
    requests: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

export async function PATCH(request: Request) {
  const admin = await requireAdminUser();
  if (!admin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const schema = z.object({
    id: z.string().min(1),
    status: z
      .enum([
        "submitted",
        "needs_review",
        "in_review",
        "needs_info",
        "quoted",
        "accepted",
        "in_progress",
        "shipped",
        "completed",
        "declined",
        "cancelled",
      ])
      .optional(),
    internalNotes: z.string().max(4000).optional(),
    declineReason: z.string().max(1000).optional(),
    quote: z
      .object({
        subtotalInr: z.number().int().min(1),
        gstRate: z.number().int().min(0).max(28).default(18),
        validUntil: z.string().min(4),
        notes: z.string().max(1000).optional(),
      })
      .optional(),
  });

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const db = getAdminDb();
  const docRef = db.collection("custom_requests").doc(parsed.data.id);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = { updatedAt: now };
  let eventStatus = parsed.data.status;
  let eventNote = "Updated by admin.";

  if (parsed.data.internalNotes !== undefined) {
    updates.internalNotes = parsed.data.internalNotes;
  }

  if (parsed.data.quote) {
    const subtotalInr = parsed.data.quote.subtotalInr;
    const gstRate = parsed.data.quote.gstRate;
    const gstInr = Math.round((subtotalInr * gstRate) / 100);
    const totalInr = subtotalInr + gstInr;

    updates.quote = {
      subtotalInr,
      gstRate,
      gstInr,
      totalInr,
      validUntil: parsed.data.quote.validUntil,
      notes: parsed.data.quote.notes ?? "",
      quotedAt: now,
      quotedBy: admin.user.id,
    };
    updates.status = "quoted";
    eventStatus = "quoted";
    eventNote = `Quote sent: Rs. ${subtotalInr} + Rs. ${gstInr} GST (${gstRate}%) = Rs. ${totalInr}.`;
  } else if (parsed.data.status) {
    updates.status = parsed.data.status;
    if (parsed.data.status === "declined" && parsed.data.declineReason) {
      updates.declineReason = parsed.data.declineReason;
      eventNote = `Declined: ${parsed.data.declineReason}`;
    } else {
      eventNote = `Status changed to ${parsed.data.status}.`;
    }
  }

  await docRef.update(updates);
  if (eventStatus) {
    await docRef.collection("events").add({
      status: eventStatus,
      actor: admin.user.id,
      note: eventNote,
      createdAt: now,
    });
  }

  return NextResponse.json({ ok: true, status: updates.status ?? snap.data()?.status });
}
