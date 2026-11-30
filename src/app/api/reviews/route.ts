import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const reviewSchema = z.object({
  productId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(120).optional(),
  body: z.string().min(5).max(1500),
});

export async function POST(request: Request) {
  const { user, profile } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Sign in to post a review" }, { status: 401 });

  const json = await request.json().catch(() => null);
  const parsed = reviewSchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid review" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const ordersSnap = await db
    .collection("orders")
    .where("user_id", "==", user.id)
    .where("payment_status", "==", "paid")
    .get();

  const verifiedPurchase = ordersSnap.docs.some((doc) => {
    const items = (doc.data().order_items ?? []) as { product_id?: string }[];
    return items.some((i) => i.product_id === parsed.data.productId);
  });

  const docId = `${parsed.data.productId}_${user.id}`;
  const reviewData = {
    id: docId,
    product_id: parsed.data.productId,
    user_id: user.id,
    author_name: profile?.full_name || "Maker",
    rating: parsed.data.rating,
    title: parsed.data.title ?? null,
    body: parsed.data.body,
    is_verified_purchase: verifiedPurchase,
    is_approved: true,
    created_at: new Date().toISOString(),
  };

  await db.collection("reviews").doc(docId).set(reviewData, { merge: true });
  return NextResponse.json(
    { review: { ...reviewData, profiles: { full_name: reviewData.author_name } } },
    { status: 201 }
  );
}
