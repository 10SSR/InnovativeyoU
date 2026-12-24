import { NextResponse } from "next/server";
import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

const safetyActionSchema = z.object({
  action: z.enum(["block", "unblock", "mute", "unmute", "restrict", "unrestrict"]),
  targetUid: z.string().min(1).max(128),
});

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Community database is unavailable." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = safetyActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const { action, targetUid } = parsed.data;
  if (targetUid === user.id) {
    return NextResponse.json({ error: "Invalid target user." }, { status: 400 });
  }

  const db = getAdminDb();
  const now = new Date().toISOString();

  if (action === "block") {
    const blockRef = db.collection("blocks").doc(`${user.id}_${targetUid}`);
    const outFollow = db.collection("follows").doc(`${user.id}_${targetUid}`);
    const inFollow = db.collection("follows").doc(`${targetUid}_${user.id}`);

    await db.runTransaction(async (tx) => {
      const [outSnap, inSnap] = await Promise.all([tx.get(outFollow), tx.get(inFollow)]);
      tx.set(blockRef, { blockerUid: user.id, blockedUid: targetUid, createdAt: now });
      if (outSnap.exists) {
        const wasActive = outSnap.data()?.status === "active";
        tx.delete(outFollow);
        if (wasActive) {
          tx.set(db.collection("users").doc(user.id), { followingCount: FieldValue.increment(-1) }, { merge: true });
          tx.set(db.collection("users").doc(targetUid), { followersCount: FieldValue.increment(-1) }, { merge: true });
        }
      }
      if (inSnap.exists) {
        const wasActive = inSnap.data()?.status === "active";
        tx.delete(inFollow);
        if (wasActive) {
          tx.set(db.collection("users").doc(targetUid), { followingCount: FieldValue.increment(-1) }, { merge: true });
          tx.set(db.collection("users").doc(user.id), { followersCount: FieldValue.increment(-1) }, { merge: true });
        }
      }
    });
    return NextResponse.json({ blocked: true });
  }

  if (action === "unblock") {
    await db.collection("blocks").doc(`${user.id}_${targetUid}`).delete();
    return NextResponse.json({ blocked: false });
  }

  if (action === "mute") {
    await db.collection("mutes").doc(`${user.id}_${targetUid}`).set({
      muterUid: user.id,
      mutedUid: targetUid,
      createdAt: now,
    });
    return NextResponse.json({ muted: true });
  }

  if (action === "unmute") {
    await db.collection("mutes").doc(`${user.id}_${targetUid}`).delete();
    return NextResponse.json({ muted: false });
  }

  if (action === "restrict") {
    await db.collection("restricts").doc(`${user.id}_${targetUid}`).set({
      restricterUid: user.id,
      restrictedUid: targetUid,
      createdAt: now,
    });
    return NextResponse.json({ restricted: true });
  }

  if (action === "unrestrict") {
    await db.collection("restricts").doc(`${user.id}_${targetUid}`).delete();
    return NextResponse.json({ restricted: false });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
