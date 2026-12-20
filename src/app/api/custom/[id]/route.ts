import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, getAdminStorage, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { CustomRequest } from "@/lib/custom/types";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, profile } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const { id } = await params;
  const db = getAdminDb();
  const docRef = db.collection("custom_requests").doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const data = snap.data() as CustomRequest;
  const isAdmin = profile?.role === "admin";
  if (data.userId !== user.id && !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [eventsSnap, msgsSnap] = await Promise.all([
    docRef.collection("events").orderBy("createdAt", "asc").get(),
    docRef.collection("messages").orderBy("createdAt", "asc").get(),
  ]);

  const bucket = getAdminStorage().bucket();
  const filesWithUrls = await Promise.all(
    (data.files ?? []).map(async (f) => {
      try {
        const [signedUrl] = await bucket.file(f.storagePath).getSignedUrl({
          action: "read",
          expires: Date.now() + 15 * 60 * 1000,
        });
        return { ...f, downloadUrl: signedUrl };
      } catch {
        return { ...f, downloadUrl: null };
      }
    })
  );

  const safeData = isAdmin ? data : { ...data, internalNotes: undefined };

  return NextResponse.json({
    request: { ...safeData, id: snap.id, files: filesWithUrls },
    events: eventsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    messages: msgsSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, profile } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const { id } = await params;
  const db = getAdminDb();
  const docRef = db.collection("custom_requests").doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const data = snap.data() as CustomRequest;
  const isAdmin = profile?.role === "admin";
  if (data.userId !== user.id && !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const bodySchema = z.discriminatedUnion("action", [
    z.object({
      action: z.literal("message"),
      text: z.string().min(1).max(2000),
    }),
    z.object({ action: z.literal("accept_quote") }),
    z.object({ action: z.literal("decline_quote") }),
    z.object({ action: z.literal("cancel") }),
  ]);

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid action" }, { status: 400 });
  }

  const now = new Date().toISOString();

  if (parsed.data.action === "message") {
    await docRef.collection("messages").add({
      senderId: user.id,
      senderRole: isAdmin ? "admin" : "customer",
      text: parsed.data.text.trim(),
      createdAt: now,
    });
    await docRef.update({ updatedAt: now });
    return NextResponse.json({ ok: true });
  }

  if (parsed.data.action === "accept_quote") {
    if (data.status !== "quoted" || !data.quote) {
      return NextResponse.json({ error: "No active quote to accept." }, { status: 400 });
    }
    await docRef.update({
      status: "accepted",
      acceptedAt: now,
      acceptedBy: user.id,
      updatedAt: now,
    });
    await docRef.collection("events").add({
      status: "accepted",
      actor: user.id,
      note: `Quote accepted (Total Rs. ${data.quote.totalInr}, incl. GST).`,
      createdAt: now,
    });
    return NextResponse.json({ ok: true, status: "accepted" });
  }

  if (parsed.data.action === "decline_quote") {
    if (data.status !== "quoted") {
      return NextResponse.json({ error: "No active quote to decline." }, { status: 400 });
    }
    await docRef.update({
      status: "declined",
      declineReason: "Quote declined by customer",
      updatedAt: now,
    });
    await docRef.collection("events").add({
      status: "declined",
      actor: user.id,
      note: "Customer declined the quote.",
      createdAt: now,
    });
    return NextResponse.json({ ok: true, status: "declined" });
  }

  // cancel
  await docRef.update({ status: "cancelled", updatedAt: now });
  await docRef.collection("events").add({
    status: "cancelled",
    actor: user.id,
    note: "Request cancelled by user.",
    createdAt: now,
  });
  return NextResponse.json({ ok: true, status: "cancelled" });
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user, profile } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Not configured" }, { status: 503 });
  }

  const { id } = await params;
  const db = getAdminDb();
  const docRef = db.collection("custom_requests").doc(id);
  const snap = await docRef.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Request not found" }, { status: 404 });
  }

  const data = snap.data() as CustomRequest;
  const isAdmin = profile?.role === "admin";
  if (data.userId !== user.id && !isAdmin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  if (!isAdmin && !["declined", "cancelled"].includes(data.status)) {
    return NextResponse.json(
      { error: "Only declined or cancelled requests can be deleted." },
      { status: 400 }
    );
  }

  const bucket = getAdminStorage().bucket();
  for (const f of data.files ?? []) {
    await bucket.file(f.storagePath).delete({ ignoreNotFound: true });
  }
  await docRef.delete();

  return NextResponse.json({ ok: true });
}
