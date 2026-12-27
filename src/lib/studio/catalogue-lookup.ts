import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import type { Product } from "@/types/domain";
import { STUDIO_PARTS_LIBRARY } from "./parts";
import { resolveCatalogueMatchesFromProducts } from "./parts/catalog-resolve";
import type { CatalogueMatch, EnrichedStudioPart } from "./parts/types";
import type { DesignSpec } from "./spec-schema";

export { resolveCatalogueMatchesFromProducts };

export async function lookupCatalogueForKeys(
  libraryKeys: string[]
): Promise<Map<string, CatalogueMatch | null>> {
  const empty = new Map<string, CatalogueMatch | null>();
  for (const k of libraryKeys) empty.set(k, null);

  if (!isFirebaseAdminConfigured() || libraryKeys.length === 0) {
    return empty;
  }

  try {
    const db = getAdminDb();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const snap = await Promise.race([
      db.collection("products").where("is_active", "==", true).get(),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 2000);
      }),
    ]).finally(() => {
      if (timer) clearTimeout(timer);
    });
    if (!snap) return empty;
    const products = snap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));
    return resolveCatalogueMatchesFromProducts(products, libraryKeys);
  } catch {
    return empty;
  }
}

export async function getEnrichedPartsLibrary(): Promise<EnrichedStudioPart[]> {
  const keys = STUDIO_PARTS_LIBRARY.map((p) => p.key);
  const matches = await lookupCatalogueForKeys(keys);
  return STUDIO_PARTS_LIBRARY.map((def) => ({
    ...def,
    catalogue: matches.get(def.key) ?? null,
  }));
}

/**
 * Populates spec.parts[].sku strictly from live catalogue lookup.
 * Always clears any AI-invented SKU if there is no real catalogue match.
 */
export async function attachVerifiedSkusToSpec(spec: DesignSpec): Promise<{
  spec: DesignSpec;
  catalogueByKey: Record<string, CatalogueMatch | null>;
}> {
  const uniqueKeys = Array.from(new Set(spec.parts.map((p) => p.libraryKey)));
  const matches = await lookupCatalogueForKeys(uniqueKeys);
  const catalogueByKey: Record<string, CatalogueMatch | null> = {};
  for (const [k, v] of matches.entries()) {
    catalogueByKey[k] = v;
  }

  return {
    spec: {
      ...spec,
      parts: spec.parts.map((p) => ({
        ...p,
        sku: matches.get(p.libraryKey)?.sku ?? null,
      })),
    },
    catalogueByKey,
  };
}
