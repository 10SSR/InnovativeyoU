import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { areBlocked, hydratePostsForViewer } from "@/lib/community/server";
import type { CommunityPost } from "@/types/community";

export async function GET(
  request: Request,
  context: { params: Promise<{ postId: string }> }
) {
  const { postId } = await context.params;
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const { user, profile } = await getCurrentUserAndProfile(request);
  const viewerUid = user?.id ?? null;
  const isAdmin = profile?.role === "admin";
  const db = getAdminDb();

  const snap = await db.collection("posts").doc(postId).get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  const post = { id: snap.id, ...snap.data() } as CommunityPost;

  if (post.status !== "live" && post.authorUid !== viewerUid && !isAdmin) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  if (viewerUid && viewerUid !== post.authorUid && !isAdmin && (await areBlocked(viewerUid, post.authorUid))) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }

  const [hydrated] = await hydratePostsForViewer([post], viewerUid);
  return NextResponse.json({ post: hydrated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ postId: string }> }
) {
  const { postId } = await context.params;
  const { user, profile } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in first." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const db = getAdminDb();
  const ref = db.collection("posts").doc(postId);
  const snap = await ref.get();
  if (!snap.exists) {
    return NextResponse.json({ error: "Post not found." }, { status: 404 });
  }
  const data = snap.data() as CommunityPost;
  const isAdmin = profile?.role === "admin";
  if (data.authorUid !== user.id && !isAdmin) {
    return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  }

  await ref.delete();
  if (data.status === "live") {
    await db
      .collection("users")
      .doc(data.authorUid)
      .set({ postsCount: FieldValue.increment(-1) }, { merge: true });
  }
  return NextResponse.json({ deleted: true });
}
