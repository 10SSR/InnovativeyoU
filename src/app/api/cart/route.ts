import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireShopLiveResponse } from "@/lib/shop-mode.server";

const cartItemSchema = z.object({
  productId: z.string().min(1),
  slug: z.string().min(1),
  name: z.string().min(1),
  sku: z.string().min(1),
  pricePaise: z.number().int().min(0),
  mrpPaise: z.number().int().min(0),
  gstRate: z.number().min(0),
  imageUrl: z.string().nullable(),
  stockQty: z.number().int().min(0),
  quantity: z.number().int().min(1).max(50),
});

const putCartSchema = z.object({
  items: z.array(cartItemSchema).max(50),
});

export async function GET() {
  const blocked = await requireShopLiveResponse();
  if (blocked) return blocked;

  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminDb();
  const snap = await db.collection("carts").doc(user.id).get();
  return NextResponse.json({ items: snap.exists ? snap.data()?.items ?? [] : [] });
}

export async function PUT(request: Request) {
  const blocked = await requireShopLiveResponse();
  if (blocked) return blocked;

  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = putCartSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid cart items" }, { status: 400 });
  }

  const db = getAdminDb();
  await db.collection("carts").doc(user.id).set({
    user_id: user.id,
    items: parsed.data.items,
    updated_at: new Date().toISOString(),
  });

  return NextResponse.json({ saved: true });
}
