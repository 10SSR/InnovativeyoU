import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const itemSchema = z.object({
  projectId: z.string().min(1),
  productId: z.string().min(1),
  quantity: z.number().int().min(1).max(100).default(1),
});

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = itemSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Invalid item" }, { status: 400 });

  const db = getAdminDb();
  const projSnap = await db.collection("projects").doc(parsed.data.projectId).get();
  if (!projSnap.exists || projSnap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  const prodSnap = await db.collection("products").doc(parsed.data.productId).get();
  if (!prodSnap.exists) return NextResponse.json({ error: "Product not found" }, { status: 404 });

  const itemRef = db
    .collection("project_items")
    .doc(`${parsed.data.projectId}_${parsed.data.productId}`);
  const itemData = {
    id: itemRef.id,
    project_id: parsed.data.projectId,
    product_id: parsed.data.productId,
    quantity: parsed.data.quantity,
    notes: null,
  };
  await itemRef.set(itemData);

  return NextResponse.json(
    { item: { ...itemData, products: { id: prodSnap.id, ...prodSnap.data() } } },
    { status: 201 }
  );
}

export async function DELETE(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const projectId = searchParams.get("projectId");
  const itemId = searchParams.get("itemId");
  if (!projectId || !itemId) return NextResponse.json({ error: "Missing params" }, { status: 400 });

  const db = getAdminDb();
  const projSnap = await db.collection("projects").doc(projectId).get();
  if (!projSnap.exists || projSnap.data()?.user_id !== user.id) {
    return NextResponse.json({ error: "Project not found" }, { status: 404 });
  }

  await db.collection("project_items").doc(itemId).delete();
  return NextResponse.json({ deleted: true });
}
