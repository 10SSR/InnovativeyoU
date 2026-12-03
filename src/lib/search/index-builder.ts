import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { Category, Kit, KitItem, Product } from "@/types/domain";
import { createSearchEngine, type SearchIndexItem, type SearchIndexPayload } from "./engine";
import type MiniSearch from "minisearch";

interface CachedServerIndex {
  payload: SearchIndexPayload;
  engine: MiniSearch<SearchIndexItem>;
  builtAt: number;
}

let serverIndexCache: CachedServerIndex | null = null;
let cacheVersionCounter = 1;
const SERVER_CACHE_TTL_MS = 1000 * 60 * 5; // 5 minutes

export function invalidateSearchIndexCache(): void {
  serverIndexCache = null;
  cacheVersionCounter += 1;
}

export async function getServerSearchIndex(): Promise<CachedServerIndex> {
  if (serverIndexCache && Date.now() - serverIndexCache.builtAt < SERVER_CACHE_TTL_MS) {
    return serverIndexCache;
  }

  const payload = await buildSearchIndexPayload();
  const engine = createSearchEngine(payload.items);
  serverIndexCache = {
    payload,
    engine,
    builtAt: Date.now(),
  };
  return serverIndexCache;
}

export async function buildSearchIndexPayload(): Promise<SearchIndexPayload> {
  if (!isFirebaseAdminConfigured()) {
    return {
      version: `v${cacheVersionCounter}-empty`,
      generatedAt: new Date().toISOString(),
      items: [],
      categories: [],
      synonyms: {},
    };
  }

  const db = getAdminDb();
  const [catSnap, prodSnap, kitSnap, synSnap] = await Promise.all([
    db.collection("categories").orderBy("sort_order", "asc").get(),
    db.collection("products").where("is_active", "==", true).get(),
    db.collection("kits").where("is_active", "==", true).get(),
    db.collection("search_synonyms").get(),
  ]);

  const categories = catSnap.docs.map((d) => ({
    id: d.id,
    name: (d.data() as Category).name,
    slug: (d.data() as Category).slug,
  }));
  const catById = new Map(categories.map((c) => [c.id, c]));

  const products = prodSnap.docs.map((d) => ({
    ...(d.data() as Product),
    id: d.id,
  }));
  const prodById = new Map(products.map((p) => [p.id, p]));

  const synonyms: Record<string, string[]> = {};
  for (const doc of synSnap.docs) {
    const row = doc.data() as { term?: string; synonyms?: string[] };
    if (row.term && Array.isArray(row.synonyms)) {
      synonyms[row.term.toLowerCase()] = row.synonyms;
    }
  }

  const items: SearchIndexItem[] = [];

  for (const p of products) {
    const cat = p.category_id ? catById.get(p.category_id) : undefined;
    const elec = p.product_electrical ?? null;
    const attrs = p.attributes ?? null;
    items.push({
      id: `product:${p.id}`,
      entityId: p.id,
      type: "product",
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      sku: p.sku,
      categorySlug: cat?.slug ?? "",
      categoryName: cat?.name ?? "",
      tags: p.tags ?? [],
      tagsText: (p.tags ?? []).join(" "),
      shortDescription: p.short_description ?? "",
      pricePaise: p.price_paise,
      mrpPaise: p.mrp_paise,
      stockQty: p.stock_qty,
      inStock: p.stock_qty > 0,
      imageUrl: p.product_images?.[0]?.url ?? null,
      ratingAvg: p.rating_avg ?? 0,
      ratingCount: p.rating_count ?? 0,
      popularityScore: p.popularity_score ?? p.stock_qty,
      createdAt: p.created_at ?? "",
      sizeClass: attrs?.size_class ?? undefined,
      projectType: attrs?.project_types?.[0] ?? undefined,
      hasTutorial: attrs?.has_tutorial ?? false,
      componentRole: elec?.component_role ?? null,
      voltageMin: elec?.operating_voltage_min ?? null,
      voltageMax: elec?.operating_voltage_max ?? null,
      logicLevelV: elec?.logic_level_v ?? null,
      interfaces: elec?.interfaces ?? [],
      electricalVerified: elec?.verification_status ?? null,
      weightG: attrs?.weight_g ?? null,
      attributes: attrs,
    });
  }

  for (const kDoc of kitSnap.docs) {
    const raw = kDoc.data() as Kit & { items?: KitItem[] };
    // Only include published kits (or legacy kits without status field that have is_active=true)
    if (raw.status && raw.status !== "published") continue;

    const kitItems = raw.items ?? raw.kit_items ?? [];
    let separatePaise = 0;
    let totalWeightG = 0;
    let allRequiredInStock = true;
    const tagSet = new Set<string>(raw.tags ?? []);
    if (raw.projectType) tagSet.add(raw.projectType);
    if (raw.sizeClass) tagSet.add(raw.sizeClass);
    if (raw.performanceTier) tagSet.add(raw.performanceTier);

    for (const ki of kitItems) {
      const prod = prodById.get(ki.product_id);
      if (!prod) {
        if (!ki.is_optional) allRequiredInStock = false;
        continue;
      }
      separatePaise += prod.price_paise * ki.quantity;
      totalWeightG += (prod.attributes?.weight_g ?? 0) * ki.quantity;
      if (!ki.is_optional && prod.stock_qty < ki.quantity) {
        allRequiredInStock = false;
      }
      for (const t of prod.tags ?? []) tagSet.add(t);
    }

    const discount = Number(raw.discount_percent ?? 0);
    const kitPricePaise = Math.round(separatePaise * (1 - discount / 100));

    items.push({
      id: `kit:${kDoc.id}`,
      entityId: kDoc.id,
      type: "kit",
      slug: raw.slug,
      name: raw.name,
      brand: "InnovativeyoU Kit",
      sku: `KIT-${raw.slug.toUpperCase().slice(0, 12)}`,
      categorySlug: "kits",
      categoryName: "Complete Kits",
      tags: Array.from(tagSet),
      tagsText: Array.from(tagSet).join(" "),
      shortDescription: raw.description ?? "",
      pricePaise: kitPricePaise,
      mrpPaise: separatePaise,
      stockQty: allRequiredInStock ? 10 : 0,
      inStock: allRequiredInStock,
      imageUrl: raw.image_url ?? raw.images?.[0] ?? null,
      ratingAvg: 4.8,
      ratingCount: 0,
      popularityScore: 1000,
      createdAt: raw.createdAt ?? "",
      level: raw.level,
      difficulty: raw.difficulty,
      ageRange: raw.ageRange,
      sizeClass: raw.sizeClass ?? "any",
      performanceTier: raw.performanceTier ?? "standard",
      projectType: raw.projectType ?? "robotics",
      solderingRequired: raw.solderingRequired ?? false,
      discountPercent: discount,
      itemCount: kitItems.length,
      estimatedBuildTime: raw.estimatedBuildTime ?? null,
      hasTutorial: Boolean(raw.tutorialUrl || raw.guideContent),
      weightG: totalWeightG > 0 ? totalWeightG : null,
    });
  }

  return {
    version: `v${cacheVersionCounter}-${items.length}-${Date.now().toString(36)}`,
    generatedAt: new Date().toISOString(),
    items,
    categories,
    synonyms,
  };
}
