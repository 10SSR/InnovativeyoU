import "server-only";
import { cache } from "react";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { Category, Kit, KitItem, Product } from "@/types/domain";

export const getCategories = cache(async (): Promise<Category[]> => {
  if (!isFirebaseAdminConfigured()) return [];
  try {
    const db = getAdminDb();
    const snap = await db.collection("categories").orderBy("sort_order", "asc").get();
    return snap.docs.map((d) => ({ id: d.id, ...d.data() }) as Category);
  } catch {
    return [];
  }
});

export interface ProductFilterParams {
  categorySlug?: string;
  brand?: string;
  inStockOnly?: boolean;
  minPricePaise?: number;
  maxPricePaise?: number;
  voltage?: string;
  iface?: string;
  sort?: "popular" | "price_asc" | "price_desc" | "newest";
  page?: number;
  pageSize?: number;
}

export async function getFilteredProducts(params: ProductFilterParams): Promise<{
  products: Product[];
  total: number;
}> {
  if (!isFirebaseAdminConfigured()) return { products: [], total: 0 };

  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(48, Math.max(1, params.pageSize ?? 12));

  try {
    const db = getAdminDb();
    const categories = await getCategories();
    const catById = new Map(categories.map((c) => [c.id, c]));

    let categoryId: string | undefined;
    if (params.categorySlug) {
      const cat = categories.find((c) => c.slug === params.categorySlug);
      if (!cat) return { products: [], total: 0 };
      categoryId = cat.id;
    }

    const snap = await db.collection("products").where("is_active", "==", true).get();
    let list = snap.docs.map((d) => {
      const data = d.data() as Product;
      return {
        ...data,
        id: d.id,
        categories: data.category_id ? catById.get(data.category_id) ?? null : null,
      };
    });

    if (categoryId) list = list.filter((p) => p.category_id === categoryId);
    if (params.brand) {
      const b = params.brand.toLowerCase();
      list = list.filter((p) => p.brand.toLowerCase() === b);
    }
    if (params.inStockOnly) list = list.filter((p) => p.stock_qty > 0);
    if (params.minPricePaise !== undefined) {
      list = list.filter((p) => p.price_paise >= params.minPricePaise!);
    }
    if (params.maxPricePaise !== undefined) {
      list = list.filter((p) => p.price_paise <= params.maxPricePaise!);
    }

    if (params.voltage) {
      const targetV = Number(params.voltage);
      if (!Number.isNaN(targetV)) {
        list = list.filter((p) => {
          const e = p.product_electrical;
          if (!e) return false;
          const inRange =
            e.operating_voltage_min !== null &&
            e.operating_voltage_max !== null &&
            targetV >= Number(e.operating_voltage_min) &&
            targetV <= Number(e.operating_voltage_max);
          return inRange || Number(e.logic_level_v) === targetV;
        });
      }
    }

    if (params.iface) {
      const targetIface = params.iface.toUpperCase();
      list = list.filter((p) =>
        p.product_electrical?.interfaces?.some((i) => i.toUpperCase() === targetIface)
      );
    }

    switch (params.sort) {
      case "price_asc":
        list.sort((a, b) => a.price_paise - b.price_paise);
        break;
      case "price_desc":
        list.sort((a, b) => b.price_paise - a.price_paise);
        break;
      case "newest":
        list.sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""));
        break;
      default:
        list.sort((a, b) => b.stock_qty - a.stock_qty || a.name.localeCompare(b.name));
    }

    const total = list.length;
    const from = (page - 1) * pageSize;
    return { products: list.slice(from, from + pageSize), total };
  } catch {
    return { products: [], total: 0 };
  }
}

export async function getProductBySlug(slug: string): Promise<{
  product: Product | null;
  relations: { relation: string; related: Product }[];
  usedInKits: Kit[];
  reviews: {
    id: string;
    rating: number;
    title: string | null;
    body: string;
    is_verified_purchase: boolean;
    created_at: string;
    profiles?: { full_name: string | null } | null;
  }[];
}> {
  if (!isFirebaseAdminConfigured()) {
    return { product: null, relations: [], usedInKits: [], reviews: [] };
  }
  try {
    const db = getAdminDb();
    const snap = await db
      .collection("products")
      .where("slug", "==", slug)
      .where("is_active", "==", true)
      .limit(1)
      .get();

    if (snap.empty) {
      return { product: null, relations: [], usedInKits: [], reviews: [] };
    }

    const doc = snap.docs[0]!;
    const raw = doc.data() as Product & {
      relations?: { relation: string; related_slug: string }[];
    };
    const categories = await getCategories();
    const category = raw.category_id
      ? categories.find((c) => c.id === raw.category_id) ?? null
      : null;

    const product: Product = { ...raw, id: doc.id, categories: category };

    // Resolve relations by related_slug
    const relations: { relation: string; related: Product }[] = [];
    if (raw.relations && raw.relations.length > 0) {
      const slugs = raw.relations.map((r) => r.related_slug);
      const relSnap = await db.collection("products").where("slug", "in", slugs.slice(0, 10)).get();
      const bySlug = new Map(
        relSnap.docs.map((d) => [d.data().slug as string, { ...(d.data() as Product), id: d.id }])
      );
      for (const r of raw.relations) {
        const target = bySlug.get(r.related_slug);
        if (target) relations.push({ relation: r.relation, related: target });
      }
    }

    // Kits containing this product
    const kits = await getActiveKits();
    const usedInKits = kits.filter((k) =>
      k.kit_items.some((ki) => ki.product_id === product.id || ki.products?.slug === product.slug)
    );

    // Reviews
    const revSnap = await db
      .collection("reviews")
      .where("product_id", "==", product.id)
      .where("is_approved", "==", true)
      .get();

    const reviews = revSnap.docs
      .map((d) => ({
        id: d.id,
        ...(d.data() as {
          rating: number;
          title: string | null;
          body: string;
          is_verified_purchase: boolean;
          created_at: string;
          author_name?: string;
        }),
      }))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((r) => ({
        ...r,
        profiles: { full_name: r.author_name ?? "Maker" },
      }));

    return { product, relations, usedInKits, reviews };
  } catch {
    return { product: null, relations: [], usedInKits: [], reviews: [] };
  }
}

export const getActiveKits = cache(async (): Promise<(Kit & { kit_items: KitItem[] })[]> => {
  if (!isFirebaseAdminConfigured()) return [];
  try {
    const db = getAdminDb();
    const [kitSnap, prodSnap] = await Promise.all([
      db.collection("kits").where("is_active", "==", true).get(),
      db.collection("products").where("is_active", "==", true).get(),
    ]);

    const prodById = new Map<string, Product>(
      prodSnap.docs.map((d) => [d.id, { ...(d.data() as Product), id: d.id }])
    );

    const results: (Kit & { kit_items: KitItem[] })[] = [];
    for (const d of kitSnap.docs) {
      const kitData = d.data() as Kit & { items?: Omit<KitItem, "products">[] };
      if (kitData.status && kitData.status !== "published") continue;

      const kitItems: KitItem[] = (kitData.items ?? []).map((item) => ({
        ...item,
        kit_id: d.id,
        products: prodById.get(item.product_id),
      }));

      let separatePaise = 0;
      let weightG = 0;
      let inStock = true;
      const missingItems: string[] = [];

      for (const ki of kitItems) {
        if (!ki.products) {
          if (!ki.is_optional) {
            inStock = false;
            missingItems.push(ki.product_id);
          }
          continue;
        }
        separatePaise += ki.products.price_paise * ki.quantity;
        weightG += (ki.products.attributes?.weight_g ?? 0) * ki.quantity;
        if (!ki.is_optional && ki.products.stock_qty < ki.quantity) {
          inStock = false;
          missingItems.push(ki.products.name);
        }
      }

      const discount = Number(kitData.discount_percent ?? 0);
      const computedPricePaise = Math.round(separatePaise * (1 - discount / 100));

      results.push({
        ...kitData,
        id: d.id,
        kit_items: kitItems,
        computed_separate_paise: separatePaise,
        computed_price_paise: computedPricePaise,
        computed_weight_g: weightG,
        in_stock: inStock,
        missing_items: missingItems,
      });
    }

    return results;
  } catch {
    return [];
  }
});
