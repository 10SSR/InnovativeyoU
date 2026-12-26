import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

const itemSchema = z.object({
  productId: z.string().min(1).max(160),
  slug: z.string().max(200).default(""),
  name: z.string().min(1).max(240),
  sku: z.string().max(100).optional(),
  category: z.string().max(120).nullable().optional(),
  imageUrl: z.string().max(600).nullable().optional(),
  specSummary: z.string().max(400).nullable().optional(),
  quantity: z.number().int().min(1).max(999),
  notes: z.string().max(500).default(""),
  userPriceInr: z.number().min(0).max(10_000_000).nullable().default(null),
  addedAt: z.string().max(60).optional(),
});

const putSchema = z.object({
  items: z.array(itemSchema).max(200),
});

export async function GET() {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const db = getAdminDb();
  const snap = await db.collection("users").doc(user.id).collection("partsList").get();
  const items = snap.docs.map((d) => ({
    ...d.data(),
    productId: d.id,
  }));
  return NextResponse.json({ items });
}

export async function PUT(request: Request) {
  const { user } = await getCurrentUserAndProfile();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = putSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid parts list payload" },
      { status: 400 }
    );
  }

  const db = getAdminDb();
  const col = db.collection("users").doc(user.id).collection("partsList");
  const existing = await col.get();
  const keepIds = new Set(parsed.data.items.map((i) => i.productId));
  const batch = db.batch();

  for (const doc of existing.docs) {
    if (!keepIds.has(doc.id)) {
      batch.delete(doc.ref);
    }
  }

  const nowIso = new Date().toISOString();
  for (const item of parsed.data.items) {
    const safeId = item.productId.replace(/[/\\]/g, "_");
    batch.set(col.doc(safeId), {
      productId: safeId,
      slug: item.slug,
      name: item.name,
      sku: item.sku ?? null,
      category: item.category ?? null,
      imageUrl: item.imageUrl ?? null,
      specSummary: item.specSummary ?? null,
      quantity: item.quantity,
      notes: item.notes,
      userPriceInr: item.userPriceInr,
      addedAt: item.addedAt ?? nowIso,
      updatedAt: nowIso,
    });
  }

  await batch.commit();
  return NextResponse.json({ saved: true, count: parsed.data.items.length });
}
