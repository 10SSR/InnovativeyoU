import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { sanitizeSearchQuery } from "./config";
import { runLocalSearch, type SearchIndexItem, type SearchSuggestion } from "./engine";
import { getServerSearchIndex } from "./index-builder";
import { interpretSearchIntent, type SearchIntent } from "./intent";

export function normalizeSearchQuery(raw: string): string {
  return sanitizeSearchQuery(raw).toLowerCase();
}

export async function runSmartSearch({
  query,
  categorySlug,
  inStockOnly = false,
  kitLimit = 24,
  productLimit = 24,
  logSearch = true,
}: {
  query: string;
  categorySlug?: string;
  inStockOnly?: boolean;
  kitLimit?: number;
  productLimit?: number;
  logSearch?: boolean;
}): Promise<{
  kits: SearchIndexItem[];
  products: SearchIndexItem[];
  suggestions: SearchSuggestion[];
  totalKits: number;
  totalProducts: number;
  intent: SearchIntent | null;
  didYouMean: string | null;
  matchedIntentLabel: string | null;
}> {
  const normalized = normalizeSearchQuery(query);
  if (!normalized || !isFirebaseAdminConfigured()) {
    return {
      kits: [],
      products: [],
      suggestions: [],
      totalKits: 0,
      totalProducts: 0,
      intent: null,
      didYouMean: null,
      matchedIntentLabel: null,
    };
  }

  const { payload, engine } = await getServerSearchIndex();
  const baseResults = runLocalSearch(engine, payload.items, normalized, {
    categories: payload.categories,
    synonyms: payload.synonyms,
    kitLimit,
    productLimit,
  });

  let kits = baseResults.kits;
  let products = baseResults.products;
  let suggestions = baseResults.suggestions;
  let totalKits = baseResults.totalKits;
  let totalProducts = baseResults.totalProducts;
  const matchedIntentLabel = baseResults.matchedIntentLabel;

  let intent: SearchIntent | null = null;
  if (kits.length + products.length < 2 && normalized.length >= 3) {
    intent = await interpretSearchIntent(normalized);
    if (intent && intent.keywords.length > 0) {
      const intentRes = runLocalSearch(engine, payload.items, intent.keywords.join(" "), {
        categories: payload.categories,
        synonyms: payload.synonyms,
        kitLimit,
        productLimit,
      });
      if (intentRes.kits.length > 0) {
        kits = intentRes.kits;
        totalKits = intentRes.totalKits;
      }
      if (intentRes.products.length > 0) {
        products = intentRes.products;
        totalProducts = intentRes.totalProducts;
      }
      if (intentRes.suggestions.length > 0) {
        suggestions = intentRes.suggestions;
      }
    }
  }

  if (categorySlug) {
    products = products.filter((p) => p.categorySlug === categorySlug);
  }
  if (inStockOnly) {
    kits = kits.filter((k) => k.inStock);
    products = products.filter((p) => p.inStock);
  }

  if (logSearch) {
    try {
      const db = getAdminDb();
      await db.collection("search_logs").add({
        query: sanitizeSearchQuery(query),
        results_count: totalKits + totalProducts,
        action: "server_search",
        created_at: new Date().toISOString(),
      });
    } catch {
      // non-blocking
    }
  }

  return {
    kits,
    products,
    suggestions,
    totalKits,
    totalProducts,
    intent,
    didYouMean: null,
    matchedIntentLabel,
  };
}
