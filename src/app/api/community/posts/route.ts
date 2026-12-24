import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  checkSpam,
  createPostSchema,
  enforceCommunityRateLimit,
  extractMentions,
} from "@/lib/community/safety";
import {
  createNotification,
  flagItemForModeration,
  getBlockedUidSet,
  getFollowedUidSet,
  getMutedUidSet,
  hydratePostsForViewer,
} from "@/lib/community/server";
import type { CommunityPost } from "@/types/community";

export async function GET(request: Request) {
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ posts: [], nextCursor: null });
  }

  const { searchParams } = new URL(request.url);
  const feed = searchParams.get("feed") ?? "home";
  const typeFilter = searchParams.get("type");
  const tagFilter = searchParams.get("tag")?.trim().toLowerCase();
  const limitParam = Math.min(24, Math.max(1, Number(searchParams.get("limit") ?? 12)));
  const cursor = searchParams.get("cursor");

  const { user } = await getCurrentUserAndProfile(request);
  const viewerUid = user?.id ?? null;

  const db = getAdminDb();
  const [blockedSet, mutedSet, followedSet] = await Promise.all([
    getBlockedUidSet(viewerUid),
    getMutedUidSet(viewerUid),
    feed === "home" && viewerUid ? getFollowedUidSet(viewerUid) : Promise.resolve(new Set<string>()),
  ]);

  let items: CommunityPost[] = [];
  let usedFallback = false;
  let lastDocCreatedAt: string | null = null;
  let fetchedCount = 0;

  try {
    let query = db
      .collection("posts")
      .where("status", "==", "live")
      .where("visibility", "==", "public")
      .orderBy("createdAt", "desc")
      .limit(limitParam * 3);

    if (cursor) {
      query = query.startAfter(cursor);
    }

    const snap = await query.get();
    fetchedCount = snap.docs.length;
    lastDocCreatedAt = snap.docs[snap.docs.length - 1]?.data()?.createdAt ?? null;
    items = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as CommunityPost);
  } catch (err) {
    const code = (err as { code?: number | string })?.code;
    const message = err instanceof Error ? err.message : "";
    const isMissingIndex =
      code === 9 ||
      code === "failed-precondition" ||
      message.toLowerCase().includes("requires an index");

    if (!isMissingIndex) {
      console.error("[community/posts] Firestore query error:", code, message);
      return NextResponse.json(
        { error: "We couldn't load posts right now. Please try again." },
        { status: 503 }
      );
    }

    // Fallback when composite index in firestore.indexes.json isn't deployed yet
    usedFallback = true;
    try {
      const fallbackSnap = await db
        .collection("posts")
        .where("status", "==", "live")
        .limit(limitParam * 5)
        .get();
      let all = fallbackSnap.docs
        .map((d) => ({ id: d.id, ...d.data() }) as CommunityPost)
        .filter((p) => p.visibility === "public")
        .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

      if (cursor) {
        all = all.filter((p) => (p.createdAt ?? "") < cursor);
      }
      fetchedCount = all.length;
      items = all;
      lastDocCreatedAt = all[Math.min(all.length, limitParam * 3) - 1]?.createdAt ?? null;
    } catch (fallbackErr) {
      console.error("[community/posts] Fallback query error:", fallbackErr);
      return NextResponse.json(
        { error: "We couldn't load posts right now. Please try again." },
        { status: 503 }
      );
    }
  }

  // Filter blocked & muted authors
  items = items.filter(
    (p) => !blockedSet.has(p.authorUid) && !mutedSet.has(p.authorUid)
  );

  if (typeFilter) {
    items = items.filter((p) => p.type === typeFilter);
  }
  if (tagFilter) {
    items = items.filter((p) =>
      (p.tags ?? []).some((t) => t.toLowerCase() === tagFilter)
    );
  }

  if (feed === "home" && viewerUid) {
    const allowedAuthors = new Set(followedSet);
    allowedAuthors.add(viewerUid);
    const fromFollowing = items.filter((p) => allowedAuthors.has(p.authorUid));
    // Home feed shows posts from people you follow (+ own posts)
    items = fromFollowing;
  } else if (feed === "explore" && viewerUid) {
    // Explore shows public posts from everyone else
    items = items.filter((p) => p.authorUid !== viewerUid);
  }

  const page = items.slice(0, limitParam);
  const hydrated = await hydratePostsForViewer(page, viewerUid);
  const nextCursor = fetchedCount >= limitParam * 3 ? lastDocCreatedAt : null;

  const res = NextResponse.json({
    posts: hydrated,
    nextCursor,
    followingCount: followedSet.size,
  });
  if (usedFallback) {
    res.headers.set("x-community-query", "fallback-unindexed");
  }
  return res;
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to post." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Community database is unavailable." }, { status: 503 });
  }

  const db = getAdminDb();
  const userSnap = await db.collection("users").doc(user.id).get();
  if (!userSnap.exists || !userSnap.data()?.onboarded) {
    return NextResponse.json(
      { error: "Please finish setting up your Innovator profile first." },
      { status: 400 }
    );
  }
  if (userSnap.data()?.isSuspended) {
    return NextResponse.json(
      { error: "Your account is currently suspended from posting." },
      { status: 403 }
    );
  }

  const rate = await enforceCommunityRateLimit("post", user.id);
  if (!rate.allowed) {
    return NextResponse.json({ error: rate.message }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Please check your post fields.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const data = parsed.data;
  if (!data.caption.trim() && data.media.length === 0) {
    return NextResponse.json(
      { error: "Add a caption or at least one image." },
      { status: 400 }
    );
  }

  // Basic spam check against user's recent captions
  const recentSnap = await db
    .collection("posts")
    .where("authorUid", "==", user.id)
    .orderBy("createdAt", "desc")
    .limit(5)
    .get();
  const recentTexts = recentSnap.docs.map((d) => String(d.data().caption ?? ""));
  const spam = checkSpam(data.caption, recentTexts);

  const authorIsPrivate = Boolean(userSnap.data()?.isPrivate);
  const visibility = data.visibility ?? (authorIsPrivate ? "followers" : "public");
  const normalizedTags = Array.from(
    new Set(
      data.tags
        .map((t) => t.trim().replace(/^#/, "").toLowerCase())
        .filter(Boolean)
    )
  ).slice(0, 15);
  const mentions = extractMentions(data.caption);
  const now = new Date().toISOString();

  // Flagged items go to moderation queue rather than being silently deleted
  const status = spam.flagged ? "flagged" : "live";

  const postDoc = {
    authorUid: user.id,
    type: data.type,
    caption: data.caption.trim(),
    media: data.media,
    tags: normalizedTags,
    mentions,
    partsUsed: data.type === "project" ? data.partsUsed : [],
    groupId: data.groupId ?? null,
    likesCount: 0,
    commentsCount: 0,
    savesCount: 0,
    visibility,
    status,
    createdAt: now,
    updatedAt: now,
  };

  const ref = await db.collection("posts").add(postDoc);
  if (status === "live") {
    await db
      .collection("users")
      .doc(user.id)
      .set({ postsCount: FieldValue.increment(1) }, { merge: true });
  } else {
    await flagItemForModeration({
      targetPath: `posts/${ref.id}`,
      targetType: "post",
      reasons: spam.reasons,
      authorUid: user.id,
    });
  }

  // Mention notifications (only if live)
  if (status === "live" && mentions.length > 0) {
    const unameSnaps = await db.getAll(
      ...mentions.map((u) => db.collection("usernames").doc(u))
    );
    await Promise.all(
      unameSnaps
        .filter((s) => s.exists)
        .map((s) =>
          createNotification(String(s.data()!.uid), {
            type: "mention",
            actorUid: user.id,
            refPath: `/community/post/${ref.id}`,
            snippet: data.caption.trim(),
          })
        )
    );
  }

  const [hydrated] = await hydratePostsForViewer(
    [{ id: ref.id, ...postDoc } as CommunityPost],
    user.id
  );

  return NextResponse.json(
    {
      post: hydrated,
      flagged: spam.flagged,
      message: spam.flagged
        ? "Your post was sent to moderation review before going live."
        : "Post published!",
    },
    { status: 201 }
  );
}
