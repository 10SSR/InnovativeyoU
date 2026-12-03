import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { Category, Kit, KitAvailability, KitItem, Product } from "@/types/domain";
import { computeProjectTypeBadges } from "@/lib/kits/badges";
import {
  createSearchEngine,
  getOrBuildVocabulary,
  type SearchFallbackConfig,
  type SearchIndexItem,
  type SearchIndexPayload,
  type SearchKitItemSummary,
} from "./engine";
import type { SearchVocabulary } from "./typo";
import type MiniSearch from "minisearch";

interface CachedServerIndex {
  payload: SearchIndexPayload;
  engine: MiniSearch<SearchIndexItem>;
  vocabulary: SearchVocabulary;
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
  const vocabulary = getOrBuildVocabulary(payload.items, payload.categories, payload.synonyms);
  serverIndexCache = {
    payload,
    engine,
    vocabulary,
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
  const [catSnap, prodSnap, kitSnap, synSnap, fallbackSnap] = await Promise.all([
    db.collection("categories").orderBy("sort_order", "asc").get(),
    db.collection("products").where("is_active", "==", true).get(),
    db.collection("kits").where("is_active", "==", true).get(),
    db.collection("search_synonyms").get(),
    db.collection("site_config").doc("search_fallback").get(),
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

  const kitItemsList: SearchIndexItem[] = [];

  for (const kDoc of kitSnap.docs) {
    const raw = kDoc.data() as Kit & { items?: KitItem[] };
    // Only include published kits (or legacy kits without status field that have is_active=true)
    if (raw.status && raw.status !== "published") continue;

    const kitItems = raw.items ?? raw.kit_items ?? [];
    let separatePaise = 0;
    let totalWeightG = 0;
    let allPartsHaveWeight = kitItems.length > 0;
    let allRequiredBuyable = kitItems.length > 0;
    let somePartsInStock = false;
    let hasPlaceholderPart = false;
    const itemsSummary: SearchKitItemSummary[] = [];

    const tagSet = new Set<string>(raw.tags ?? []);
    if (raw.projectType) tagSet.add(raw.projectType);
    if (raw.family) tagSet.add(raw.family);
    if (raw.sizeClass) tagSet.add(raw.sizeClass);
    if (raw.performanceTier || raw.tier) tagSet.add(raw.performanceTier ?? raw.tier!);
    for (const st of raw.suitabilityTags ?? []) tagSet.add(st);
    for (const bt of raw.branchTags ?? []) tagSet.add(bt);
    if (raw.platform) tagSet.add(raw.platform);

    for (const ki of kitItems) {
      const prod = prodById.get(ki.product_id);
      if (!prod) {
        if (!ki.is_optional) {
          allRequiredBuyable = false;
          hasPlaceholderPart = true;
        }
        allPartsHaveWeight = false;
        continue;
      }

      const isPlaceholder =
        Boolean(prod.is_placeholder) ||
        prod.availability === "coming_soon" ||
        !Number.isFinite(prod.price_paise) ||
        prod.price_paise <= 0;

      if (isPlaceholder) {
        if (!ki.is_optional) {
          hasPlaceholderPart = true;
          allRequiredBuyable = false;
        }
      } else {
        separatePaise += prod.price_paise * ki.quantity;
        if (prod.stock_qty >= ki.quantity) {
          somePartsInStock = true;
        } else if (!ki.is_optional) {
          allRequiredBuyable = false;
        }
      }

      const w = prod.attributes?.weight_g;
      if (typeof w === "number" && w > 0 && prod.attributes?.verification_status === "verified") {
        totalWeightG += w * ki.quantity;
      } else {
        allPartsHaveWeight = false;
      }

      for (const t of prod.tags ?? []) tagSet.add(t);

      itemsSummary.push({
        productId: prod.id,
        slug: prod.slug,
        name: prod.name,
        sku: prod.sku,
        pricePaise: prod.price_paise ?? 0,
        mrpPaise: prod.mrp_paise ?? 0,
        gstRate: prod.gst_rate ?? 18,
        imageUrl: prod.product_images?.[0]?.url ?? null,
        stockQty: prod.stock_qty ?? 0,
        quantity: ki.quantity,
        isRequired: !ki.is_optional,
      });
    }

    let availability: KitAvailability = "coming_soon";
    if (allRequiredBuyable && !hasPlaceholderPart) {
      availability = "in_stock";
    } else if (!hasPlaceholderPart && somePartsInStock) {
      availability = "partial";
    } else {
      availability = "coming_soon";
    }

    const discount = Number(raw.bundleDiscountPercent ?? raw.discount_percent ?? 0);
    const kitPricePaise = hasPlaceholderPart ? 0 : Math.round(separatePaise * (1 - discount / 100));
    const weightVerified = Boolean(raw.weightVerified) || (allPartsHaveWeight && totalWeightG > 0);
    const computedWeight = raw.totalWeightG ?? (totalWeightG > 0 ? totalWeightG : null);

    kitItemsList.push({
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
      mrpPaise: hasPlaceholderPart ? 0 : separatePaise,
      stockQty: availability === "in_stock" ? 10 : 0,
      inStock: availability === "in_stock",
      availability,
      imageUrl: raw.image_url ?? raw.images?.[0] ?? null,
      ratingAvg: 4.8,
      ratingCount: 0,
      popularityScore: availability === "in_stock" ? 1000 : 800,
      createdAt: raw.createdAt ?? "",
      level: raw.level,
      difficulty: raw.difficulty,
      ageRange: raw.ageRange ?? `Ages ${raw.intendedAgeMin ?? 14}+`,
      sizeClass: raw.sizeClass ?? "any",
      performanceTier: raw.tier ?? raw.performanceTier ?? "standard",
      projectType: raw.projectType ?? "robotics",
      family: raw.family ?? raw.familySlug ?? null,
      buildType: raw.buildType,
      suitabilityTags: raw.suitabilityTags ?? [],
      branchTags: raw.branchTags ?? [],
      platform: raw.platform ?? null,
      powerSource: raw.powerSource ?? null,
      connectivity: raw.connectivity ?? [],
      weightVerified,
      verifiedMetrics: raw.verifiedMetrics,
      designGoals: raw.designGoals ?? [],
      scaleClass: raw.scaleClass ?? null,
      driveType: raw.driveType ?? null,
      terrain: raw.terrain ?? null,
      completionLevel: raw.completionLevel ?? null,
      solderingRequired: raw.solderingRequired ?? false,
      discountPercent: discount,
      itemCount: kitItems.length,
      estimatedBuildTime: raw.estimatedBuildTime ?? null,
      hasTutorial: Boolean(raw.tutorialUrl || raw.guideContent),
      weightG: computedWeight,
      itemsSummary,
    });
  }

  // Compute verified badges per projectType
  const kitsByProjectType = new Map<string, SearchIndexItem[]>();
  for (const k of kitItemsList) {
    const pt = (k.projectType ?? "other").toLowerCase();
    const arr = kitsByProjectType.get(pt) ?? [];
    arr.push(k);
    kitsByProjectType.set(pt, arr);
  }
  for (const group of kitsByProjectType.values()) {
    const { badgesByKitId } = computeProjectTypeBadges(group);
    for (const k of group) {
      k.badges = badgesByKitId.get(k.id) ?? [];
    }
  }

  items.push(...kitItemsList);

  const fallbackRaw = fallbackSnap.exists ? (fallbackSnap.data() as Partial<SearchFallbackConfig>) : undefined;
  const fallbackConfig: SearchFallbackConfig | undefined =
    fallbackRaw && (Array.isArray(fallbackRaw.kitIds) || Array.isArray(fallbackRaw.productIds))
      ? {
          kitIds: Array.isArray(fallbackRaw.kitIds) ? fallbackRaw.kitIds : [],
          productIds: Array.isArray(fallbackRaw.productIds) ? fallbackRaw.productIds : [],
        }
      : undefined;

  return {
    version: `v${cacheVersionCounter}-${items.length}-${Date.now().toString(36)}`,
    generatedAt: new Date().toISOString(),
    items,
    categories,
    synonyms,
    fallbackConfig,
  };
}
