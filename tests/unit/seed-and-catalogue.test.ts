import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadAndValidateSeed,
  validateSeedProducts,
  SEED_CATEGORY_MAP,
  type SeedProduct,
} from "@/lib/catalogue/seed-loader";
import {
  buildNewProductDoc,
  runSeedSync,
  type SeedBatchWriter,
  type SeedStoreAdapter,
} from "@/lib/catalogue/seed-sync";
import { buildProductSearchItems } from "@/lib/search/product-index";
import { createSearchEngine, runLocalSearch, type SearchIndexItem } from "@/lib/search/engine";
import { getOrBuildVocabulary } from "@/lib/search/engine";
import type { Product } from "@/types/domain";

function createInMemoryStore(): {
  store: SeedStoreAdapter;
  collections: Record<string, Map<string, Record<string, unknown>>>;
} {
  const collections: Record<string, Map<string, Record<string, unknown>>> = {
    categories: new Map(),
    products: new Map(),
    product_costs: new Map(),
  };

  const getSnap = (col: string, id: string) => {
    const data = collections[col]?.get(id);
    return {
      exists: Boolean(data),
      data: () => (data ? { ...data } : undefined),
    };
  };

  const store: SeedStoreAdapter = {
    getCategory: async (id) => getSnap("categories", id),
    getProduct: async (sku) => getSnap("products", sku),
    getProductCost: async (sku) => getSnap("product_costs", sku),
    createBatch: (): SeedBatchWriter => {
      const ops: (() => void)[] = [];
      return {
        set: (col, id, data, merge = false) => {
          ops.push(() => {
            const map = collections[col] ?? (collections[col] = new Map());
            const prev = merge ? map.get(id) ?? {} : {};
            map.set(id, { ...prev, ...data });
          });
        },
        update: (col, id, data) => {
          ops.push(() => {
            const map = collections[col]!;
            const prev = map.get(id) ?? {};
            map.set(id, { ...prev, ...data });
          });
        },
        commit: async () => {
          for (const op of ops) op();
        },
      };
    },
  };

  return { store, collections };
}

describe("products.seed.json validation & price integer maths", () => {
  it("loads and validates all 44 seed products with integer paise prices", () => {
    const items = loadAndValidateSeed();
    expect(items).toHaveLength(44);
    expect(items.filter((i) => i.published)).toHaveLength(36);
    expect(items.filter((i) => !i.published)).toHaveLength(8);

    for (const item of items) {
      expect(Number.isInteger(item.priceInr)).toBe(true);
      expect(Number.isInteger(item.pricePaise)).toBe(true);
      expect(item.priceInr).toBeGreaterThan(0);
      expect(item.pricePaise).toBe(item.priceInr * 100);
      expect(item.adminOnlyCost).toBeDefined();
    }
  });

  it("fails loudly on duplicate SKU, duplicate slug, price mismatch, non-integer price, or missing adminOnlyCost", () => {
    const items = loadAndValidateSeed();
    const base = items[0]!;

    // Duplicate SKU
    expect(() =>
      validateSeedProducts([
        base,
        { ...base, slug: "different-slug" },
      ])
    ).toThrow(/Duplicate SKU/);

    // Duplicate slug
    expect(() =>
      validateSeedProducts([
        base,
        { ...base, sku: "IYU-999" },
      ])
    ).toThrow(/Duplicate slug/);

    // pricePaise !== priceInr * 100
    expect(() =>
      validateSeedProducts([{ ...base, pricePaise: base.pricePaise + 1 }])
    ).toThrow();

    // Non-integer price
    expect(() =>
      validateSeedProducts([{ ...base, priceInr: 10.5, pricePaise: 1050 }])
    ).toThrow();

    // Missing adminOnlyCost
    const noCost = { ...base } as Partial<SeedProduct>;
    delete noCost.adminOnlyCost;
    expect(() => validateSeedProducts([noCost])).toThrow();
  });
});

describe("seed idempotency & manual-edit preservation", () => {
  it("creates 44 products on first run and makes 0 changes on second run", async () => {
    const items = loadAndValidateSeed();
    const { store, collections } = createInMemoryStore();

    const first = await runSeedSync(items, store, {
      apply: true,
      updatePrices: false,
    });
    expect(first.created).toHaveLength(44);
    expect(first.updated).toHaveLength(0);
    expect(first.unchanged).toHaveLength(0);
    expect(collections.products.size).toBe(44);
    expect(collections.product_costs.size).toBe(44);

    // Second run must create/update nothing
    const second = await runSeedSync(items, store, {
      apply: true,
      updatePrices: false,
    });
    expect(second.created).toHaveLength(0);
    expect(second.updated).toHaveLength(0);
    expect(second.unchanged).toHaveLength(44);
  });

  it("never overwrites admin manual edits (stock_qty, product_images, published, description_final)", async () => {
    const items = loadAndValidateSeed();
    const { store, collections } = createInMemoryStore();

    await runSeedSync(items, store, { apply: true, updatePrices: false });

    // Simulate admin manual edits on IYU-001
    const existing = collections.products.get("IYU-001")!;
    collections.products.set("IYU-001", {
      ...existing,
      stock_qty: 25,
      published: false,
      is_active: false,
      description_final: "Admin curated description",
      product_images: [{ id: "img-1", product_id: "IYU-001", url: "/img.png", alt: "Uno", sort_order: 0 }],
    });

    await runSeedSync(items, store, { apply: true, updatePrices: false });

    const after = collections.products.get("IYU-001")!;
    expect(after.stock_qty).toBe(25);
    expect(after.published).toBe(false);
    expect(after.is_active).toBe(false);
    expect(after.description_final).toBe("Admin curated description");
    expect(after.product_images).toHaveLength(1);
  });
});

describe("search index security, aliases & typo tolerance", () => {
  it("excludes unpublished products, adminOnlyCost, and internal_note, and supports typo-tolerant alias search with kits first", () => {
    const seedItems = loadAndValidateSeed();
    const nowIso = "2026-12-17T00:00:00.000Z";

    const products: Product[] = seedItems.map((item) => {
      const doc = buildNewProductDoc(item, nowIso) as unknown as Product;
      return doc;
    });

    const catById = new Map(
      Object.entries(SEED_CATEGORY_MAP).map(([name, id]) => [id, { id, name, slug: id }])
    );

    const indexedProducts = buildProductSearchItems(products, catById);

    // Only 36 published products are indexed (8 unpublished excluded)
    expect(indexedProducts).toHaveLength(36);

    const serialized = JSON.stringify(indexedProducts);
    expect(serialized).not.toContain("adminOnlyCost");
    expect(serialized).not.toContain("stretchBuyExGst");
    expect(serialized).not.toContain("Compatible board. Do not label as Arduino brand");
    expect(indexedProducts.some((p) => p.sku === "IYU-004")).toBe(false);
    expect(indexedProducts.some((p) => p.sku === "IYU-028")).toBe(false);

    // Add a kit to verify kits-first ordering
    const kitItem: SearchIndexItem = {
      id: "kit:drone-starter",
      entityId: "drone-starter",
      type: "kit",
      slug: "drone-starter",
      name: "Drone Starter Kit",
      brand: "InnovativeyoU Kit",
      sku: "KIT-DRONE-1",
      categorySlug: "kits",
      categoryName: "Kits & Sets",
      tags: ["drone", "quadcopter"],
      tagsText: "drone quadcopter",
      shortDescription: "Beginner drone kit",
      pricePaise: 299900,
      mrpPaise: 329900,
      stockQty: 5,
      inStock: true,
      imageUrl: null,
      ratingAvg: 5,
      ratingCount: 1,
      popularityScore: 100,
      createdAt: nowIso,
    };

    const allItems = [kitItem, ...indexedProducts];
    const engine = createSearchEngine(allItems);
    const vocab = getOrBuildVocabulary(allItems);

    for (const query of ["dlone", "arduinno", "ultrasonc", "esp 32"]) {
      const res = runLocalSearch(engine, allItems, query, { vocabulary: vocab });
      expect(res.kits.length + res.products.length).toBeGreaterThan(0);
    }

    const droneRes = runLocalSearch(engine, allItems, "dlone", { vocabulary: vocab });
    expect(droneRes.kits.length).toBeGreaterThan(0);
    expect(droneRes.products.length).toBeGreaterThan(0);
  });
});

describe("firestore.rules security checks", () => {
  it("denies all client access to product_costs, restricts products to published-only reads and admin-SDK writes, and validates stock_notifications", () => {
    const rules = fs.readFileSync(
      path.resolve(process.cwd(), "firestore.rules"),
      "utf8"
    );

    expect(rules).toMatch(/match \/product_costs\/\{sku\}\s*\{\s*allow read, write: if false;/);
    expect(rules).toMatch(/match \/products\/\{productId\}[\s\S]*?allow write: if false;/);
    expect(rules).toMatch(/match \/price_history\/\{entryId\}[\s\S]*?allow write: if false;/);
    expect(rules).toMatch(/match \/stock_notifications\/\{docId\}[\s\S]*?allow create: if/);
  });
});
