import { NextResponse } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getBlockedUidSet, hydratePostsForViewer, toPublicSummary } from "@/lib/community/server";
import type { CommunityPost, InnovatorProfile } from "@/types/community";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().toLowerCase();
  if (!q || !isFirebaseAdminConfigured()) {
    return NextResponse.json({ people: [], tags: [], posts: [], groups: [] });
  }

  const { user } = await getCurrentUserAndProfile(request);
  const viewerUid = user?.id ?? null;
  const blockedSet = await getBlockedUidSet(viewerUid);
  const db = getAdminDb();

  const [usersSnap, postsSnap] = await Promise.all([
    db.collection("users").where("onboarded", "==", true).limit(100).get(),
    db
      .collection("posts")
      .where("status", "==", "live")
      .where("visibility", "==", "public")
      .orderBy("createdAt", "desc")
      .limit(80)
      .get(),
  ]);

  const people = usersSnap.docs
    .filter((d) => !blockedSet.has(d.id))
    .map((d) => ({ ...(d.data() as InnovatorProfile), uid: d.id }))
    .filter((u) => {
      // Do not surface minor private accounts to strangers in broad search unless exact username match
      if (u.isMinor && u.uid !== viewerUid && u.username !== q) return false;
      return (
        u.username?.toLowerCase().includes(q) ||
        u.displayName?.toLowerCase().includes(q) ||
        (u.interests ?? []).some((i) => i.toLowerCase().includes(q))
      );
    })
    .slice(0, 20)
    .map((u) => toPublicSummary(u.uid, u));

  const tagCounts = new Map<string, number>();
  const matchedPosts: CommunityPost[] = [];

  for (const d of postsSnap.docs) {
    const post = { id: d.id, ...d.data() } as CommunityPost;
    if (blockedSet.has(post.authorUid)) continue;
    for (const tag of post.tags ?? []) {
      const lower = tag.toLowerCase();
      if (lower.includes(q)) {
        tagCounts.set(lower, (tagCounts.get(lower) ?? 0) + 1);
      }
    }
    const inCaption = post.caption.toLowerCase().includes(q);
    const inTags = (post.tags ?? []).some((t) => t.toLowerCase().includes(q));
    if (inCaption || inTags) {
      matchedPosts.push(post);
    }
  }

  const tags = Array.from(tagCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([tag, count]) => ({ tag, count }));

  const hydratedPosts = await hydratePostsForViewer(matchedPosts.slice(0, 20), viewerUid);

  return NextResponse.json({
    people,
    tags,
    posts: hydratedPosts,
    groups: [], // Groups ship in Phase 2
  });
}
