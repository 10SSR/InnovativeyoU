import { NextResponse } from "next/server";
import { z } from "zod";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { enforceCommunityRateLimit } from "@/lib/community/safety";
import { areBlocked, createNotification, getAuthorSummaries } from "@/lib/community/server";

const followActionSchema = z.object({
  action: z.enum(["follow", "unfollow", "accept", "decline", "remove_follower"]),
  targetUid: z.string().min(1).max(128),
});

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ requests: [], followers: [], following: [] });
  }

  const { searchParams } = new URL(request.url);
  const kind = searchParams.get("kind") ?? "requests";
  const targetUid = searchParams.get("uid") || user.id;
  const db = getAdminDb();

  if (kind === "requests") {
    const snap = await db
      .collection("follows")
      .where("followedUid", "==", user.id)
      .where("status", "==", "pending")
      .get();
    const uids = snap.docs.map((d) => String(d.data().followerUid));
    const map = await getAuthorSummaries(uids);
    return NextResponse.json({
      requests: uids.map((uid) => map.get(uid)).filter(Boolean),
    });
  }

  if (kind === "followers") {
    const snap = await db
      .collection("follows")
      .where("followedUid", "==", targetUid)
      .where("status", "==", "active")
      .limit(100)
      .get();
    const uids = snap.docs.map((d) => String(d.data().followerUid));
    const map = await getAuthorSummaries(uids);
    return NextResponse.json({
      users: uids.map((uid) => map.get(uid)).filter(Boolean),
    });
  }

  const snap = await db
    .collection("follows")
    .where("followerUid", "==", targetUid)
    .where("status", "==", "active")
    .limit(100)
    .get();
  const uids = snap.docs.map((d) => String(d.data().followedUid));
  const map = await getAuthorSummaries(uids);
  return NextResponse.json({
    users: uids.map((uid) => map.get(uid)).filter(Boolean),
  });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Community database is unavailable." }, { status: 503 });
  }

  const body = await request.json().catch(() => null);
  const parsed = followActionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid follow request." }, { status: 400 });
  }

  const { action, targetUid } = parsed.data;
  if (targetUid === user.id) {
    return NextResponse.json({ error: "You cannot follow yourself." }, { status: 400 });
  }

  const rate = await enforceCommunityRateLimit("follow", user.id);
  if (!rate.allowed) {
    return NextResponse.json({ error: rate.message }, { status: 429 });
  }

  const db = getAdminDb();
  const now = new Date().toISOString();

  if (action === "follow") {
    if (await areBlocked(user.id, targetUid)) {
      return NextResponse.json({ error: "Unable to follow this account." }, { status: 403 });
    }
    const targetRef = db.collection("users").doc(targetUid);
    const meRef = db.collection("users").doc(user.id);
    const followRef = db.collection("follows").doc(`${user.id}_${targetUid}`);

    const resultStatus = await db.runTransaction(async (tx) => {
      const [targetSnap, followSnap] = await Promise.all([
        tx.get(targetRef),
        tx.get(followRef),
      ]);
      if (!targetSnap.exists) throw new Error("NOT_FOUND");
      if (followSnap.exists) {
        return String(followSnap.data()?.status ?? "active");
      }

      const isPrivate = Boolean(targetSnap.data()?.isPrivate);
      const status = isPrivate ? "pending" : "active";

      tx.set(followRef, {
        followerUid: user.id,
        followedUid: targetUid,
        status,
        createdAt: now,
      });

      if (status === "active") {
        tx.set(meRef, { followingCount: FieldValue.increment(1) }, { merge: true });
        tx.set(targetRef, { followersCount: FieldValue.increment(1) }, { merge: true });
      }
      return status;
    });

    await createNotification(targetUid, {
      type: resultStatus === "pending" ? "follow_request" : "follow",
      actorUid: user.id,
      refPath: `/community/profile/${targetUid}`,
    });

    return NextResponse.json({ status: resultStatus });
  }

  if (action === "unfollow") {
    const followRef = db.collection("follows").doc(`${user.id}_${targetUid}`);
    const meRef = db.collection("users").doc(user.id);
    const targetRef = db.collection("users").doc(targetUid);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(followRef);
      if (!snap.exists) return;
      const wasActive = snap.data()?.status === "active";
      tx.delete(followRef);
      if (wasActive) {
        tx.set(meRef, { followingCount: FieldValue.increment(-1) }, { merge: true });
        tx.set(targetRef, { followersCount: FieldValue.increment(-1) }, { merge: true });
      }
    });
    return NextResponse.json({ status: "none" });
  }

  if (action === "accept") {
    const followRef = db.collection("follows").doc(`${targetUid}_${user.id}`);
    const meRef = db.collection("users").doc(user.id);
    const requesterRef = db.collection("users").doc(targetUid);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(followRef);
      if (!snap.exists || snap.data()?.status !== "pending") return;
      tx.update(followRef, { status: "active", updatedAt: now });
      tx.set(meRef, { followersCount: FieldValue.increment(1) }, { merge: true });
      tx.set(requesterRef, { followingCount: FieldValue.increment(1) }, { merge: true });
    });

    await createNotification(targetUid, {
      type: "follow_accepted",
      actorUid: user.id,
      refPath: `/community`,
    });
    return NextResponse.json({ status: "active" });
  }

  if (action === "decline" || action === "remove_follower") {
    const followRef = db.collection("follows").doc(`${targetUid}_${user.id}`);
    const meRef = db.collection("users").doc(user.id);
    const requesterRef = db.collection("users").doc(targetUid);

    await db.runTransaction(async (tx) => {
      const snap = await tx.get(followRef);
      if (!snap.exists) return;
      const wasActive = snap.data()?.status === "active";
      tx.delete(followRef);
      if (wasActive) {
        tx.set(meRef, { followersCount: FieldValue.increment(-1) }, { merge: true });
        tx.set(requesterRef, { followingCount: FieldValue.increment(-1) }, { merge: true });
      }
    });
    return NextResponse.json({ status: "none" });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
