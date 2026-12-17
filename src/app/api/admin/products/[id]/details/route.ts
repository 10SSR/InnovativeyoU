import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const adminUser = await requireAdminUser();
  if (!adminUser) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  const db = getAdminDb();
  const prodRef = db.collection("products").doc(id);
  const prodSnap = await prodRef.get();
  if (!prodSnap.exists) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }

  const prodData = prodSnap.data() as { sku?: string };
  const costDocId = prodData.sku ?? id;

  const [costSnap, historySnap] = await Promise.all([
    db.collection("product_costs").doc(costDocId).get(),
    prodRef.collection("price_history").orderBy("changed_at", "desc").limit(20).get(),
  ]);

  return NextResponse.json({
    cost: costSnap.exists ? costSnap.data() : null,
    priceHistory: historySnap.docs.map((d) => ({ id: d.id, ...d.data() })),
  });
}
