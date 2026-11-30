import { NextResponse } from "next/server";
import { z } from "zod";
import { getAdminDb } from "@/lib/firebase/admin";
import { evaluateCompatibility } from "@/lib/compat/engine";
import type { Product } from "@/types/domain";

const schema = z.object({
  productIds: z.array(z.string()).optional().default([]),
  slugs: z.array(z.string()).optional().default([]),
});

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid compatibility request" }, { status: 400 });
  }

  const db = getAdminDb();
  let products: Product[] = [];

  if (parsed.data.productIds.length > 0) {
    const docs = await Promise.all(
      parsed.data.productIds.map((id) => db.collection("products").doc(id).get())
    );
    products = docs
      .filter((d) => d.exists && d.data()?.is_active)
      .map((d) => ({ ...(d.data() as Product), id: d.id }));
  } else if (parsed.data.slugs.length > 0) {
    const snap = await db
      .collection("products")
      .where("slug", "in", parsed.data.slugs.slice(0, 10))
      .get();
    products = snap.docs
      .filter((d) => d.data().is_active)
      .map((d) => ({ ...(d.data() as Product), id: d.id }));
  } else {
    return NextResponse.json(evaluateCompatibility([]));
  }

  const input = products.map((p) => ({
    id: p.id,
    slug: p.slug,
    name: p.name,
    quantity: 1,
    electrical: p.product_electrical ?? null,
  }));

  return NextResponse.json(evaluateCompatibility(input));
}
