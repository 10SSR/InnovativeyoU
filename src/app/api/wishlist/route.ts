import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireShopLiveResponse } from "@/lib/shop-mode.server";

const schema = z.object({
  productId: z.string().min(1),
});

export async function GET() {
  const blocked = await requireShopLiveResponse();
  if (blocked) return blocked;

  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminDb();
  const snap = await db.collection("wishlists").where("user_id", "==", user.id).get();
  const productIds = snap.docs.map((d) => d.data().product_id as string);

  if (productIds.length === 0) return NextResponse.json({ items: [] });

  const prodDocs = await Promise.all(
    productIds.map((pid) => db.collection("products").doc(pid).get())
  );
  const items = prodDocs
    .filter((d) => d.exists)
    .map((d) => ({
      id: d.id,
      product_id: d.id,
      products: { id: d.id, ...d.data() },
    }));

  return NextResponse.json({ items });
}

export async function POST(request: Request) {
  const blocked = await requireShopLiveResponse();
  if (blocked) return blocked;

  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });

  const db = getAdminDb();
  const docId = `${user.id}_${parsed.data.productId}`;
  const ref = db.collection("wishlists").doc(docId);
  const snap = await ref.get();

  if (snap.exists) {
    await ref.delete();
    return NextResponse.json({ added: false });
  }

  await ref.set({
    user_id: user.id,
    product_id: parsed.data.productId,
    created_at: new Date().toISOString(),
  });
  return NextResponse.json({ added: true });
}
