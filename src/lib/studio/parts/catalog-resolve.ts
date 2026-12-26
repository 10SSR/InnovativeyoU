import type { Product } from "@/types/domain";
import { getCatalogMappingForKey } from "./catalog-map";
import type { CatalogueMatch } from "./types";

function productToMatch(product: Product): CatalogueMatch {
  const img =
    Array.isArray(product.product_images) && product.product_images.length > 0
      ? product.product_images[0]?.url ?? null
      : null;

  return {
    sku: product.sku,
    productId: product.id,
    slug: product.slug,
    name: product.name,
    pricePaise: product.price_paise,
    mrpPaise: product.mrp_paise,
    gstRate: product.gst_rate ?? 18,
    stockQty: product.stock_qty,
    imageUrl: img,
  };
}

/**
 * Pure matching function (easy to unit-test with fixture products).
 * Matches strictly by explicit SKU mapping or slug hint. Never invents SKUs.
 */
export function resolveCatalogueMatchesFromProducts(
  products: Product[],
  libraryKeys: string[]
): Map<string, CatalogueMatch | null> {
  const bySku = new Map<string, Product>();
  const bySlug = new Map<string, Product>();

  for (const p of products) {
    if (!p.is_active) continue;
    if (p.sku) bySku.set(p.sku.toUpperCase(), p);
    if (p.slug) bySlug.set(p.slug.toLowerCase(), p);
  }

  const out = new Map<string, CatalogueMatch | null>();
  for (const key of libraryKeys) {
    const mapping = getCatalogMappingForKey(key);
    if (!mapping) {
      out.set(key, null);
      continue;
    }
    const found =
      bySku.get(mapping.skuKey.toUpperCase()) ??
      bySlug.get(mapping.slugHint.toLowerCase()) ??
      null;
    out.set(key, found ? productToMatch(found) : null);
  }

  return out;
}
