import {
  SEED_CATEGORY_DEFINITIONS,
  SEED_CATEGORY_MAP,
  buildNeutralDraftDescription,
  type SeedProduct,
} from "./seed-loader.ts";

export interface SeedSyncOptions {
  apply: boolean;
  updatePrices: boolean;
  onlySkus?: Set<string>;
}

export interface SeedSyncSummary {
  categoriesCreated: string[];
  categoriesExisting: string[];
  created: string[];
  updated: string[];
  unchanged: string[];
  skipped: string[];
  unpublished: { sku: string; name: string; reasons: string[] }[];
  dryRun: boolean;
}

export interface ExistingDocSnapshot {
  exists: boolean;
  data: () => Record<string, unknown> | undefined;
}

export interface SeedBatchWriter {
  set(collection: string, docId: string, data: Record<string, unknown>, merge?: boolean): void;
  update(collection: string, docId: string, data: Record<string, unknown>): void;
  commit(): Promise<void>;
}

export interface SeedStoreAdapter {
  getCategory(catId: string): Promise<ExistingDocSnapshot>;
  getProduct(sku: string): Promise<ExistingDocSnapshot>;
  getProductCost(sku: string): Promise<ExistingDocSnapshot>;
  createBatch(): SeedBatchWriter;
}

const MAX_BATCH_OPS = 400;

export function buildNewProductDoc(item: SeedProduct, nowIso: string): Record<string, unknown> {
  const categoryId = SEED_CATEGORY_MAP[item.category]!;
  const { shortDescription, description } = buildNeutralDraftDescription(item);
  const gstPercent = Math.round(item.gstRate * 100);

  return {
    id: item.sku,
    sku: item.sku,
    slug: item.slug,
    name: item.name,
    brand: "InnovativeyoU",
    short_description: shortDescription,
    description,
    category_id: categoryId,
    price_paise: item.pricePaise,
    mrp_paise: item.pricePaise,
    gst_rate: gstPercent,
    price_includes_gst: true,
    availability: item.availability,
    stock_qty: item.stock,
    is_active: item.published,
    published: item.published,
    compliance_review: item.complianceReview,
    mains_caution: item.mainsCaution,
    sell_in_packs_hint: item.sellInPacksHint,
    search_aliases: item.searchAliases,
    description_draft: item.descriptionDraft,
    description_final: null,
    internal_note: item.internalNote,
    tags: Array.from(new Set([item.sku.toLowerCase(), ...item.searchAliases])),
    applications: ["Prototyping", "Electronics & DIY"],
    product_images: [],
    product_specs: [],
    product_documents: [],
    product_electrical: null,
    created_at: nowIso,
    updated_at: nowIso,
  };
}

function shallowEqualArray(a: unknown, b: unknown): boolean {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  return a.every((v, i) => v === b[i]);
}

function costsEqual(a: Record<string, unknown> | undefined, b: Record<string, unknown>): boolean {
  if (!a) return false;
  return (
    a.referencePriceInr === b.referencePriceInr &&
    a.exGstSellingPrice === b.exGstSellingPrice &&
    a.stretchBuyExGst === b.stretchBuyExGst &&
    a.realisticBuyExGst === b.realisticBuyExGst &&
    a.maxBuyExGst === b.maxBuyExGst &&
    a.priceBasis === b.priceBasis
  );
}

export async function runSeedSync(
  items: SeedProduct[],
  store: SeedStoreAdapter,
  options: SeedSyncOptions
): Promise<SeedSyncSummary> {
  const nowIso = new Date().toISOString();
  const summary: SeedSyncSummary = {
    categoriesCreated: [],
    categoriesExisting: [],
    created: [],
    updated: [],
    unchanged: [],
    skipped: [],
    unpublished: [],
    dryRun: !options.apply,
  };

  let batch = store.createBatch();
  let opCount = 0;

  const flushIfNeeded = async (force = false) => {
    if (opCount >= MAX_BATCH_OPS || (force && opCount > 0)) {
      if (options.apply) {
        await batch.commit();
      }
      batch = store.createBatch();
      opCount = 0;
    }
  };

  // 1. Ensure categories exist (never overwrite existing ones)
  for (const catDef of SEED_CATEGORY_DEFINITIONS) {
    const snap = await store.getCategory(catDef.id);
    if (!snap.exists) {
      summary.categoriesCreated.push(`${catDef.id} (${catDef.name})`);
      batch.set("categories", catDef.id, {
        ...catDef,
        parent_id: null,
        image_url: null,
      });
      opCount += 1;
      await flushIfNeeded();
    } else {
      summary.categoriesExisting.push(catDef.id);
    }
  }

  // 2. Upsert products by SKU + product_costs/{sku}
  for (const item of items) {
    if (!item.published) {
      summary.unpublished.push({
        sku: item.sku,
        name: item.name,
        reasons: item.complianceReview,
      });
    }

    if (options.onlySkus && options.onlySkus.size > 0 && !options.onlySkus.has(item.sku)) {
      summary.skipped.push(item.sku);
      continue;
    }

    const [prodSnap, costSnap] = await Promise.all([
      store.getProduct(item.sku),
      store.getProductCost(item.sku),
    ]);

    const costDoc: Record<string, unknown> = {
      sku: item.sku,
      ...item.adminOnlyCost,
      updated_at: nowIso,
    };

    if (!prodSnap.exists) {
      const prodDoc = buildNewProductDoc(item, nowIso);
      batch.set("products", item.sku, prodDoc);
      opCount += 1;

      batch.set("product_costs", item.sku, costDoc);
      opCount += 1;

      summary.created.push(item.sku);
      await flushIfNeeded();
      continue;
    }

    // Existing product: never overwrite stock_qty, product_images, published/is_active, description_final, etc.
    const existing = prodSnap.data() ?? {};
    const existingCost = costSnap.exists ? costSnap.data() : undefined;
    const costChanged = !costsEqual(existingCost, item.adminOnlyCost as unknown as Record<string, unknown>);

    if (options.updatePrices) {
      const priceDiff: Record<string, unknown> = {};
      if (existing.price_paise !== item.pricePaise) {
        priceDiff.price_paise = item.pricePaise;
        priceDiff.mrp_paise = item.pricePaise;
      }
      if (Object.keys(priceDiff).length > 0) {
        priceDiff.updated_at = nowIso;
        batch.update("products", item.sku, priceDiff);
        opCount += 1;
      }
      if (costChanged) {
        batch.set("product_costs", item.sku, costDoc, true);
        opCount += 1;
      }
      if (Object.keys(priceDiff).length > 0 || costChanged) {
        summary.updated.push(item.sku);
      } else {
        summary.unchanged.push(item.sku);
      }
      await flushIfNeeded();
      continue;
    }

    // Default upsert on existing product: only update name/price/search_aliases if changed,
    // never overwrite stock_qty, product_images, published/is_active, description_final, etc.
    const safeDiff: Record<string, unknown> = {};
    if (existing.name !== item.name) safeDiff.name = item.name;
    if (existing.price_paise !== item.pricePaise) {
      safeDiff.price_paise = item.pricePaise;
      safeDiff.mrp_paise = item.pricePaise;
    }
    if (!shallowEqualArray(existing.search_aliases, item.searchAliases)) {
      safeDiff.search_aliases = item.searchAliases;
    }

    if (Object.keys(safeDiff).length > 0) {
      safeDiff.updated_at = nowIso;
      batch.update("products", item.sku, safeDiff);
      opCount += 1;
    }
    if (costChanged) {
      batch.set("product_costs", item.sku, costDoc, true);
      opCount += 1;
    }

    if (Object.keys(safeDiff).length > 0 || costChanged) {
      summary.updated.push(item.sku);
    } else {
      summary.unchanged.push(item.sku);
    }
    await flushIfNeeded();
  }

  await flushIfNeeded(true);
  return summary;
}
