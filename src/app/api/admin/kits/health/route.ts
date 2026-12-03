import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { invalidateSearchIndexCache } from "@/lib/search/index-builder";
import { recomputeAndSaveKit, recomputeKitsUsingProduct } from "@/lib/kits/recompute";
import type { Kit, Product } from "@/types/domain";

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const [kitSnap, prodSnap] = await Promise.all([
    db.collection("kits").get(),
    db.collection("products").get(),
  ]);

  const kits = kitSnap.docs.map((d) => {
    const k = d.data() as Kit;
    return {
      id: d.id,
      name: k.name,
      slug: k.slug,
      projectType: k.projectType ?? "other",
      status: k.status ?? "draft",
      availability: k.availability ?? "coming_soon",
      missingParts: k.missing_items ?? [],
      compatibilityStatus: k.compatibilityStatus ?? "needs_checking",
      ipPassed: k.ipCheck?.passed ?? true,
      complianceStatus: k.complianceStatus ?? "needs_review",
      weightVerified: Boolean(k.weightVerified),
    };
  });

  const placeholders = prodSnap.docs
    .map((d) => ({ ...(d.data() as Product), id: d.id }))
    .filter((p) => p.is_placeholder || p.availability === "coming_soon" || p.price_paise <= 0)
    .map((p) => ({
      id: p.id,
      sku: p.sku,
      name: p.name,
      supplierNote: p.supplier_note ?? "supplier to be confirmed",
      pricePaise: p.price_paise,
      stockQty: p.stock_qty,
    }));

  return NextResponse.json({ kits, placeholders });
}

export async function POST(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => ({}));
  const action = body?.action as string | undefined;

  if (action === "rebuild_index") {
    invalidateSearchIndexCache();
    return NextResponse.json({ ok: true, message: "Search index cache invalidated" });
  }

  if (action === "recompute_all") {
    const db = getAdminDb();
    const snap = await db.collection("kits").get();
    for (const d of snap.docs) {
      await recomputeAndSaveKit(d.id);
    }
    return NextResponse.json({ ok: true, recomputed: snap.size });
  }

  if (action === "fill_placeholder" && typeof body.productId === "string") {
    const db = getAdminDb();
    const pricePaise = Number(body.pricePaise);
    const stockQty = Number(body.stockQty ?? 0);
    if (!Number.isFinite(pricePaise) || pricePaise <= 0) {
      return NextResponse.json({ error: "Valid positive pricePaise required" }, { status: 400 });
    }
    await db.collection("products").doc(body.productId).update({
      price_paise: Math.round(pricePaise),
      mrp_paise: Math.round(Number(body.mrpPaise ?? pricePaise)),
      stock_qty: Math.max(0, Math.round(stockQty)),
      is_placeholder: false,
      availability: stockQty > 0 ? "in_stock" : "out_of_stock",
      supplier_note: body.supplierNote ?? null,
      updated_at: new Date().toISOString(),
    });
    const updatedKits = await recomputeKitsUsingProduct(body.productId);
    return NextResponse.json({ ok: true, updatedKits });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
