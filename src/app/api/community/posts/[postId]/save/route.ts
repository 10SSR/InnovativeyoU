import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";

export async function POST(
  request: Request,
  context: { params: Promise<{ postId: string }> }
) {
  const { postId } = await context.params;
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Please sign in to save posts." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ error: "Unavailable." }, { status: 503 });
  }

  const db = getAdminDb();
  const postRef = db.collection("posts").doc(postId);
  const saveRef = db.collection("saves").doc(user.id).collection("items").doc(postId);

  try {
    const result = await db.runTransaction(async (tx) => {
      const [postSnap, saveSnap] = await Promise.all([
        tx.get(postRef),
        tx.get(saveRef),
      ]);
      if (!postSnap.exists) throw new Error("NOT_FOUND");
      if (saveSnap.exists) {
        tx.delete(saveRef);
        tx.update(postRef, { savesCount: FieldValue.increment(-1) });
        return { saved: false };
      }
      tx.set(saveRef, { createdAt: new Date().toISOString() });
      tx.update(postRef, { savesCount: FieldValue.increment(1) });
      return { saved: true };
    });

    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Post not found." }, { status: 404 });
    }
    return NextResponse.json({ error: "Could not save post." }, { status: 500 });
  }
}
