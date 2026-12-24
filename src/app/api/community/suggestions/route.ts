import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getBlockedUidSet, getFollowedUidSet, toPublicSummary } from "@/lib/community/server";
import type { InnovatorProfile } from "@/types/community";

export async function GET(request: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ innovators: [], groups: [] });
  }

  const { user } = await getCurrentUserAndProfile(request);
  const viewerUid = user?.id ?? null;

  const [blockedSet, followedSet] = await Promise.all([
    getBlockedUidSet(viewerUid),
    getFollowedUidSet(viewerUid),
  ]);

  const db = getAdminDb();
  const snap = await db
    .collection("users")
    .where("onboarded", "==", true)
    .limit(40)
    .get();

  const innovators = snap.docs
    .map((d) => ({ ...(d.data() as InnovatorProfile), uid: d.id }))
    .filter((u) => {
      if (viewerUid && u.uid === viewerUid) return false;
      if (blockedSet.has(u.uid)) return false;
      if (followedSet.has(u.uid)) return false;
      if (u.isSuspended) return false;
      // Never suggest minors to strangers
      if (u.isMinor) return false;
      if (u.isPrivate) return false;
      return true;
    })
    .slice(0, 5)
    .map((u) => toPublicSummary(u.uid, u));

  return NextResponse.json({
    innovators,
    groups: [], // Groups ship in Phase 2
  });
}
