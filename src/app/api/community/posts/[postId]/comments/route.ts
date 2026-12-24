import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import {
  checkSpam,
  createCommentSchema,
  enforceCommunityRateLimit,
  extractMentions,
} from "@/lib/community/safety";
import {
  createNotification,
  flagItemForModeration,
  getAuthorSummaries,
  getBlockedUidSet,
  toPublicSummary,
} from "@/lib/community/server";
import type { PostComment } from "@/types/community";

export async function GET(
  request: Request,
  context: { params: Promise<{ postId: string }> }
) {
  const { postId } = await context.params;
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ comments: [] });
  }

  const { user } = await getCurrentUserAndProfile(request);
  const blockedSet = await getBlockedUidSet(user?.id ?? null);
  const db = getAdminDb();

  const snap = await db
    .collection("posts")
    .doc(postId)
    .collection("comments")
    .where("status", "==", "live")
    .orderBy("createdAt", "asc")
    .limit(100)
    .get();

  const rawComments: PostComment[] = snap.docs
    .map((d) => ({ id: d.id, postId, ...d.data() }) as PostComment)
    .filter((c) => !blockedSet.has(c.authorUid));

  const authors = await getAuthorSummaries(rawComments.map((c) => c.authorUid));
  const comments = rawComments.map((c) => ({
    ...c,
    author: authors.get(c.authorUid) ?? toPublicSummary(c.authorUid, null),
  }));

  return NextResponse.json({ comments });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ postId: string }> }
) {
  const { postId } = await context.params;
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to comment." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const rate = await enforceCommunityRateLimit("comment", user.id);
  if (!rate.allowed) {
    return NextResponse.json({ error: rate.message }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = createCommentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Please enter a valid comment." }, { status: 400 });
  }

  const db = getAdminDb();
  const postRef = db.collection("posts").doc(postId);
  const postSnap = await postRef.get();
  if (!postSnap.exists) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  const postAuthorUid = String(postSnap.data()!.authorUid);

  // Enforce replies one level deep
  let parentId: string | null = parsed.data.parentId ?? null;
  let parentAuthorUid: string | null = null;
  if (parentId) {
    const parentSnap = await postRef.collection("comments").doc(parentId).get();
    if (!parentSnap.exists) {
      parentId = null;
    } else {
      const pData = parentSnap.data()!;
      parentAuthorUid = String(pData.authorUid);
      if (pData.parentId) {
        parentId = String(pData.parentId);
      }
    }
  }

  const recentSnap = await postRef
    .collection("comments")
    .where("authorUid", "==", user.id)
    .orderBy("createdAt", "desc")
    .limit(5)
    .get();
  const spam = checkSpam(
    parsed.data.text,
    recentSnap.docs.map((d) => String(d.data().text ?? ""))
  );

  const status = spam.flagged ? "flagged" : "live";
  const now = new Date().toISOString();
  const commentData = {
    authorUid: user.id,
    text: parsed.data.text.trim(),
    parentId,
    likesCount: 0,
    status,
    createdAt: now,
  };

  const cRef = await postRef.collection("comments").add(commentData);
  if (status === "live") {
    await postRef.update({ commentsCount: FieldValue.increment(1) });
    await createNotification(postAuthorUid, {
      type: "comment",
      actorUid: user.id,
      refPath: `/community/post/${postId}`,
      snippet: commentData.text,
    });
    if (parentAuthorUid && parentAuthorUid !== postAuthorUid) {
      await createNotification(parentAuthorUid, {
        type: "reply",
        actorUid: user.id,
        refPath: `/community/post/${postId}`,
        snippet: commentData.text,
      });
    }
    const mentions = extractMentions(commentData.text);
    if (mentions.length > 0) {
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
              refPath: `/community/post/${postId}`,
              snippet: commentData.text,
            })
          )
      );
    }
  } else {
    await flagItemForModeration({
      targetPath: `posts/${postId}/comments/${cRef.id}`,
      targetType: "comment",
      reasons: spam.reasons,
      authorUid: user.id,
    });
  }

  const authors = await getAuthorSummaries([user.id]);
  return NextResponse.json(
    {
      comment: {
        id: cRef.id,
        postId,
        ...commentData,
        author: authors.get(user.id) ?? toPublicSummary(user.id, null),
      },
      flagged: spam.flagged,
    },
    { status: 201 }
  );
}
