import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import type { Kit, KitItem, Product } from "@/types/domain";

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const [prodSnap, kitSnap] = await Promise.all([
    db.collection("products").get(),
    db.collection("kits").get(),
  ]);

  const products = prodSnap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
  const prodById = new Map(products.map((p) => [p.id, p]));

  const missingProductData = products
    .map((p) => {
      const missing: string[] = [];
      if (!p.product_electrical) missing.push("electrical_profile");
      else if (p.product_electrical.verification_status !== "verified") {
        missing.push("unverified_electrical");
      }
      if (!p.attributes?.size_class) missing.push("size_class");
      if (p.attributes?.weight_g === undefined || p.attributes?.weight_g === null) {
        missing.push("weight_g");
      }
      if (!p.attributes?.connector_type) missing.push("connector_type");
      return { id: p.id, sku: p.sku, name: p.name, missing };
    })
    .filter((r) => r.missing.length > 0);

  const blockedKits = kitSnap.docs
    .map((d) => {
      const k = d.data() as Kit & { items?: KitItem[]; missing_parts?: string[] };
      const items = k.items ?? [];
      const outOfStock: string[] = [];
      for (const ki of items) {
        const p = prodById.get(ki.product_id);
        if (!p || (!ki.is_optional && p.stock_qty < ki.quantity)) {
          outOfStock.push(p?.name ?? ki.product_id);
        }
      }
      return {
        id: d.id,
        name: k.name,
        status: k.status ?? (k.is_active ? "published" : "draft"),
        missing_parts: k.missing_parts ?? [],
        out_of_stock_items: outOfStock,
      };
    })
    .filter((k) => k.missing_parts.length > 0 || k.out_of_stock_items.length > 0);

  return NextResponse.json({
    missingProductData,
    blockedKits,
    summary: {
      totalProducts: products.length,
      productsMissingData: missingProductData.length,
      blockedKitsCount: blockedKits.length,
    },
  });
}
