import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { areBlocked, createNotification } from "@/lib/community/server";

export async function POST(
  request: Request,
  context: { params: Promise<{ postId: string }> }
) {
  const { postId } = await context.params;
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to like posts." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const db = getAdminDb();
  const postRef = db.collection("posts").doc(postId);
  const likeRef = postRef.collection("likes").doc(user.id);

  try {
    const result = await db.runTransaction(async (tx) => {
      const [postSnap, likeSnap] = await Promise.all([
        tx.get(postRef),
        tx.get(likeRef),
      ]);
      if (!postSnap.exists) throw new Error("NOT_FOUND");
      const authorUid = String(postSnap.data()!.authorUid);
      if (likeSnap.exists) {
        tx.delete(likeRef);
        tx.update(postRef, { likesCount: FieldValue.increment(-1) });
        return {
          liked: false,
          likesCount: Math.max(0, Number(postSnap.data()!.likesCount ?? 1) - 1),
          authorUid,
        };
      }
      tx.set(likeRef, { uid: user.id, createdAt: new Date().toISOString() });
      tx.update(postRef, { likesCount: FieldValue.increment(1) });
      return {
        liked: true,
        likesCount: Number(postSnap.data()!.likesCount ?? 0) + 1,
        authorUid,
      };
    });

    if (result.liked && !(await areBlocked(user.id, result.authorUid))) {
      await createNotification(result.authorUid, {
        type: "like",
        actorUid: user.id,
        refPath: `/community/post/${postId}`,
      });
    }

    return NextResponse.json({ liked: result.liked, likesCount: result.likesCount });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    return NextResponse.json({ error: "Could not update like." }, { status: 500 });
  }
}
