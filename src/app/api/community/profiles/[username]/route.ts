import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  areBlocked,
  hydratePostsForViewer,
  toPublicSummary,
} from "@/lib/community/server";
import type { CommunityPost, FollowRelationship, InnovatorProfile } from "@/types/community";

export async function GET(
  request: Request,
  context: { params: Promise<{ username: string }> }
) {
  const { username: rawUsername } = await context.params;
  const username = rawUsername.trim().toLowerCase();
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Community database is unavailable." }, { status: 503 });
  }

  const { user } = await getCurrentUserAndProfile(request);
  const viewerUid = user?.id ?? null;
  const db = getAdminDb();

  const unameSnap = await db.collection("usernames").doc(username).get();
  if (!unameSnap.exists) {
    return NextResponse.json({ error: "Innovator not found." }, { status: 404 });
  }
  const targetUid = String(unameSnap.data()!.uid);

  if (viewerUid && viewerUid !== targetUid && (await areBlocked(viewerUid, targetUid))) {
    return NextResponse.json({ error: "Innovator not found." }, { status: 404 });
  }

  const userSnap = await db.collection("users").doc(targetUid).get();
  if (!userSnap.exists) {
    return NextResponse.json({ error: "Innovator not found." }, { status: 404 });
  }
  const raw = userSnap.data() as InnovatorProfile;
  const isOwner = viewerUid === targetUid;

  const relationship: FollowRelationship = {
    following: false,
    pending: false,
    followedBy: false,
    isFriends: false,
    blockedByViewer: false,
    mutedByViewer: false,
    restrictedByViewer: false,
  };

  if (viewerUid && !isOwner) {
    const [outSnap, inSnap, muteSnap, restrictSnap] = await Promise.all([
      db.collection("follows").doc(`${viewerUid}_${targetUid}`).get(),
      db.collection("follows").doc(`${targetUid}_${viewerUid}`).get(),
      db.collection("mutes").doc(`${viewerUid}_${targetUid}`).get(),
      db.collection("restricts").doc(`${viewerUid}_${targetUid}`).get(),
    ]);
    if (outSnap.exists) {
      const status = outSnap.data()?.status;
      relationship.following = status === "active";
      relationship.pending = status === "pending";
    }
    if (inSnap.exists && inSnap.data()?.status === "active") {
      relationship.followedBy = true;
    }
    relationship.isFriends = relationship.following && relationship.followedBy;
    relationship.mutedByViewer = muteSnap.exists;
    relationship.restrictedByViewer = restrictSnap.exists;
  }

  const canViewContent = isOwner || !raw.isPrivate || relationship.following;

  let posts: CommunityPost[] = [];
  let savedPosts: CommunityPost[] = [];
  const answeredCount = 0;

  if (canViewContent) {
    const postsSnap = await db
      .collection("posts")
      .where("authorUid", "==", targetUid)
      .where("status", "==", "live")
      .orderBy("createdAt", "desc")
      .limit(40)
      .get();

    const rawPosts = postsSnap.docs.map(
      (d) => ({ id: d.id, ...d.data() }) as CommunityPost
    );
    posts = await hydratePostsForViewer(rawPosts, viewerUid);

    if (isOwner) {
      const savesSnap = await db
        .collection("saves")
        .doc(targetUid)
        .collection("items")
        .orderBy("createdAt", "desc")
        .limit(40)
        .get();
      if (!savesSnap.empty) {
        const postRefs = savesSnap.docs.map((d) => db.collection("posts").doc(d.id));
        const postSnaps = await db.getAll(...postRefs);
        const liveSaved = postSnaps
          .filter((s) => s.exists && s.data()?.status === "live")
          .map((s) => ({ id: s.id, ...s.data() }) as CommunityPost);
        savedPosts = await hydratePostsForViewer(liveSaved, viewerUid);
      }
    }
  }

  // Never expose email, phone, or isMinor on public profile response
  const publicProfile = {
    ...toPublicSummary(targetUid, raw),
    link: raw.link ?? "",
    interests: Array.isArray(raw.interests) ? raw.interests : [],
    followersCount: Number(raw.followersCount ?? 0),
    followingCount: Number(raw.followingCount ?? 0),
    postsCount: Number(raw.postsCount ?? 0),
    hideLikeCounts: Boolean(raw.hideLikeCounts),
    createdAt: raw.createdAt ?? new Date().toISOString(),
    answeredCount,
  };

  return NextResponse.json({
    profile: publicProfile,
    isOwner,
    canViewContent,
    relationship,
    posts,
    savedPosts,
  });
}
