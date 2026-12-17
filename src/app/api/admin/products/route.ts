import { NextResponse } from "next/server";
import { z } from "zod";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { slugify } from "@/lib/utils/format";
import { invalidateSearchIndexCache } from "@/lib/search/index-builder";
import { checkIpAndNaming } from "@/lib/kits/ip-guard";
import { getAdminIpBlocklist, recomputeKitsUsingProduct } from "@/lib/kits/recompute";

const productSchema = z.object({
  sku: z.string().min(2).max(60),
  name: z.string().min(2).max(200),
  slug: z.string().optional(),
  brand: z.string().default("Generic"),
  short_description: z.string().min(2).max(300),
  description: z.string().min(2).max(5000),
  category_id: z.string().optional().nullable(),
  price_paise: z.number().int().min(0),
  price_inr: z.number().int().positive().optional(),
  mrp_paise: z.number().int().min(0),
  gst_rate: z.number().min(0).max(28).default(18),
  stock_qty: z.number().int().min(0).default(0),
  is_active: z.boolean().default(true),
  published: z.boolean().optional(),
  compliance_confirmed: z.boolean().optional(),
  description_final: z.string().max(5000).optional().nullable(),
  tags: z.array(z.string()).optional().default([]),
});

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const snap = await db.collection("products").get();
  const products = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  return NextResponse.json({ products });
}

export async function POST(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const parsed = productSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid product data" },
      { status: 400 }
    );
  }

  const extraIp = await getAdminIpBlocklist();
  const ipResult = checkIpAndNaming(
    {
      name: parsed.data.name,
      slug: parsed.data.slug,
      description: parsed.data.short_description + " " + parsed.data.description,
      tags: parsed.data.tags,
    },
    extraIp
  );
  if (!ipResult.passed) {
    return NextResponse.json(
      { error: `IP/Naming guard rejected product: ${ipResult.violations.join("; ")}` },
      { status: 400 }
    );
  }

  const slug = parsed.data.slug?.trim() || slugify(parsed.data.name);
  const db = getAdminDb();
  const ref = db.collection("products").doc(slug);
  const nowIso = new Date().toISOString();
  const product = {
    id: ref.id,
    ...parsed.data,
    slug,
    applications: [],
    product_images: [],
    product_specs: [],
    product_documents: [],
    product_electrical: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
  await ref.set(product);
  invalidateSearchIndexCache();

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "create_product",
    entity: "products",
    entity_id: ref.id,
    diff: { sku: product.sku, name: product.name },
    created_at: nowIso,
  });

  return NextResponse.json({ product }, { status: 201 });
}

export async function PATCH(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await request.json().catch(() => null);
  const id = body?.id;
  if (!id || typeof id !== "string") {
    return NextResponse.json({ error: "Product id required" }, { status: 400 });
  }

  const parsed = productSchema.partial().safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid update payload" }, { status: 400 });
  }

  const db = getAdminDb();
  const ref = db.collection("products").doc(id);
  const existingSnap = await ref.get();
  if (!existingSnap.exists) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  const existing = existingSnap.data() as Record<string, unknown>;
  const nowIso = new Date().toISOString();
  const adminActor = adminUser.user.email ?? adminUser.user.id;

  const { price_inr, compliance_confirmed, ...rest } = parsed.data;
  const nextUpdate: Record<string, unknown> = { ...rest, updated_at: nowIso };

  // Integer rupee price editing: recalculate paise automatically
  let nextPricePaise = parsed.data.price_paise;
  if (typeof price_inr === "number") {
    nextPricePaise = price_inr * 100;
    nextUpdate.price_paise = nextPricePaise;
    nextUpdate.mrp_paise = nextPricePaise;
  }

  // Compliance review gate before publishing
  const wantsPublish = parsed.data.is_active === true || parsed.data.published === true;
  const pendingReasons = Array.isArray(existing.compliance_review)
    ? (existing.compliance_review as string[])
    : [];
  const alreadyCleared = Boolean(existing.compliance_cleared_at);

  if (wantsPublish && pendingReasons.length > 0 && !alreadyCleared) {
    if (!compliance_confirmed) {
      return NextResponse.json(
        { error: "Compliance review confirmation is required before publishing this product" },
        { status: 400 }
      );
    }
    nextUpdate.compliance_cleared_by = adminActor;
    nextUpdate.compliance_cleared_at = nowIso;
    nextUpdate.is_active = true;
    nextUpdate.published = true;
  } else if (typeof parsed.data.published === "boolean") {
    nextUpdate.is_active = parsed.data.published;
  } else if (typeof parsed.data.is_active === "boolean") {
    nextUpdate.published = parsed.data.is_active;
  }

  if (typeof nextPricePaise === "number" && nextPricePaise > 0) {
    nextUpdate.is_placeholder = false;
    const effectiveStock = parsed.data.stock_qty ?? Number(existing.stock_qty ?? 0);
    if (effectiveStock > 0) {
      nextUpdate.availability = "in_stock";
    } else if (existing.availability !== "coming_soon") {
      nextUpdate.availability = "out_of_stock";
    }
  }

  const oldPricePaise = Number(existing.price_paise ?? 0);
  await ref.update(nextUpdate);

  // Record price_history subcollection on any price change
  if (typeof nextPricePaise === "number" && nextPricePaise !== oldPricePaise) {
    await ref.collection("price_history").add({
      old_price_paise: oldPricePaise,
      new_price_paise: nextPricePaise,
      old_price_inr: Math.round(oldPricePaise / 100),
      new_price_inr: Math.round(nextPricePaise / 100),
      changed_by: adminActor,
      changed_at: nowIso,
    });
  }

  await recomputeKitsUsingProduct(id);
  invalidateSearchIndexCache();
  const updated = (await ref.get()).data();

  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "update_product",
    entity: "products",
    entity_id: id,
    diff: nextUpdate,
    created_at: nowIso,
  });

  return NextResponse.json({ product: { id, ...updated } });
}

export async function DELETE(request: Request) {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "id required" }, { status: 400 });

  const db = getAdminDb();
  await db.collection("products").doc(id).delete();
  invalidateSearchIndexCache();
  await db.collection("audit_log").add({
    actor_id: adminUser.user.id,
    action: "delete_product",
    entity: "products",
    entity_id: id,
    created_at: new Date().toISOString(),
  });

  return NextResponse.json({ deleted: true });
}
