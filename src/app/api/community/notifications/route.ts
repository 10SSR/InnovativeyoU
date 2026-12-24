import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getAuthorSummaries, toPublicSummary } from "@/lib/community/server";
import type { CommunityNotification } from "@/types/community";

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ notifications: [], unreadCount: 0 });
  }

  const db = getAdminDb();
  const snap = await db
    .collection("notifications")
    .doc(user.id)
    .collection("items")
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();

  const raw: CommunityNotification[] = snap.docs.map(
    (d) => ({ id: d.id, ...d.data() }) as CommunityNotification
  );
  const actorUids = raw
    .map((n) => n.actorUid)
    .filter((uid) => uid && !uid.startsWith("system:"));
  const authors = await getAuthorSummaries(actorUids);

  const notifications = raw.map((n) => ({
    ...n,
    actor: n.actorUid?.startsWith("system:")
      ? {
          uid: n.actorUid,
          username: "innovativeyou",
          displayName: "InnovativeyoU Safety",
          photoURL: null,
          verifiedBuyer: false,
          badges: [],
          isPrivate: false,
        }
      : authors.get(n.actorUid) ?? toPublicSummary(n.actorUid, null),
  }));

  const unreadCount = notifications.filter((n) => !n.readAt).length;
  return NextResponse.json({ notifications, unreadCount });
}

export async function PATCH(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ ok: true });
  }

  const db = getAdminDb();
  const col = db.collection("notifications").doc(user.id).collection("items");
  const snap = await col.where("readAt", "==", null).limit(100).get();
  if (snap.empty) {
    return NextResponse.json({ updated: 0 });
  }
  const now = new Date().toISOString();
  const batch = db.batch();
  for (const doc of snap.docs) {
    batch.update(doc.ref, { readAt: now });
  }
  await batch.commit();
  return NextResponse.json({ updated: snap.size });
}
