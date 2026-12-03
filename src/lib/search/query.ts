import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { SEARCH_CONFIG, sanitizeSearchQuery } from "./config";
import {
  getStep4FallbackResults,
  runLocalSearch,
  type SearchIndexItem,
  type SearchResults,
  type SearchSuggestion,
} from "./engine";
import { getServerSearchIndex } from "./index-builder";
import {
  interpretSearchWithGemini,
  type SearchInterpretation,
} from "./intent";

export function normalizeSearchQuery(raw: string): string {
  return sanitizeSearchQuery(raw).toLowerCase();
}

export interface SmartSearchResponse {
  kits: SearchIndexItem[];
  products: SearchIndexItem[];
  suggestions: SearchSuggestion[];
  totalKits: number;
  totalProducts: number;
  intent: SearchInterpretation | null;
  didYouMean: string | null;
  matchedIntentLabel: string | null;
  stepUsed: 1 | 2 | 3 | 4;
  correctedQuery: string | null;
  wasCorrected: boolean;
  confidenceLevel: "exact" | "high" | "medium" | "low";
  prefixUsed: string | null;
  isFallback: boolean;
}

export async function runSmartSearch({
  query,
  categorySlug,
  inStockOnly = false,
  kitLimit = SEARCH_CONFIG.pageLimits.kits,
  productLimit = SEARCH_CONFIG.pageLimits.products,
  logSearch = true,
  bypassTypoCorrection = false,
}: {
  query: string;
  categorySlug?: string;
  inStockOnly?: boolean;
  kitLimit?: number;
  productLimit?: number;
  logSearch?: boolean;
  bypassTypoCorrection?: boolean;
}): Promise<SmartSearchResponse> {
  const normalized = normalizeSearchQuery(query);
  if (!isFirebaseAdminConfigured()) {
    return {
      kits: [],
      products: [],
      suggestions: [],
      totalKits: 0,
      totalProducts: 0,
      intent: null,
      didYouMean: null,
      matchedIntentLabel: null,
      stepUsed: 4,
      correctedQuery: null,
      wasCorrected: false,
      confidenceLevel: "low",
      prefixUsed: null,
      isFallback: true,
    };
  }

  const { payload, engine, vocabulary } = await getServerSearchIndex();

  if (!normalized) {
    const fallback = getStep4FallbackResults(
      payload.items,
      payload.categories,
      payload.fallbackConfig,
      kitLimit,
      productLimit,
      false
    );
    return {
      kits: fallback.kits,
      products: fallback.products,
      suggestions: fallback.suggestions,
      totalKits: fallback.totalKits,
      totalProducts: fallback.totalProducts,
      intent: null,
      didYouMean: null,
      matchedIntentLabel: null,
      stepUsed: 4,
      correctedQuery: null,
      wasCorrected: false,
      confidenceLevel: "low",
      prefixUsed: null,
      isFallback: true,
    };
  }

  // Step 1 (with built-in Step 3 / Step 4 fallback)
  let current: SearchResults = runLocalSearch(engine, payload.items, normalized, {
    categories: payload.categories,
    synonyms: payload.synonyms,
    vocabulary,
    fallbackConfig: payload.fallbackConfig,
    kitLimit,
    productLimit,
    bypassTypoCorrection,
    fallbackOnEmpty: true,
  });

  // Step 2: Gemini interpretation only if Step 1 was below low confidence threshold
  let intent: SearchInterpretation | null = null;
  if (
    !bypassTypoCorrection &&
    current.needsStep2 &&
    normalized.length >= SEARCH_CONFIG.aiInterpretMinChars
  ) {
    const categories = payload.categories.map((c) => c.slug || c.name).filter(Boolean);
    const projectTypes = Array.from(
      new Set(
        payload.items
          .map((i) => i.projectType)
          .filter((v): v is string => Boolean(v))
      )
    );
    const brands = Array.from(
      new Set(payload.items.map((i) => i.brand).filter((v): v is string => Boolean(v)))
    );

    intent = await interpretSearchWithGemini(normalized, {
      categories,
      projectTypes,
      brands,
    });

    if (intent && intent.intent !== "unknown" && intent.confidence >= 0.35) {
      let aiRes = runLocalSearch(engine, payload.items, intent.correctedQuery, {
        categories: payload.categories,
        synonyms: payload.synonyms,
        vocabulary,
        fallbackConfig: payload.fallbackConfig,
        kitLimit,
        productLimit,
      });

      if (
        (aiRes.stepUsed !== 1 || aiRes.totalKits + aiRes.totalProducts === 0) &&
        intent.keywords.length > 0
      ) {
        const kwRes = runLocalSearch(
          engine,
          payload.items,
          intent.keywords.join(" "),
          {
            categories: payload.categories,
            synonyms: payload.synonyms,
            vocabulary,
            fallbackConfig: payload.fallbackConfig,
            kitLimit,
            productLimit,
          }
        );
        if (kwRes.stepUsed === 1 && kwRes.totalKits + kwRes.totalProducts > 0) {
          aiRes = kwRes;
        }
      }

      if (aiRes.stepUsed === 1 && aiRes.totalKits + aiRes.totalProducts > 0) {
        current = {
          ...aiRes,
          stepUsed: 2,
          correctedQuery: intent.correctedQuery,
          wasCorrected: intent.correctedQuery.toLowerCase() !== normalized,
          confidence: intent.confidence,
          confidenceLevel: "high",
          needsStep2: false,
          isFallback: false,
        };
      }
    }
  }

  let kits = current.kits;
  let products = current.products;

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
        corrected_query: current.correctedQuery ?? null,
        step_used: current.stepUsed,
        results_count: current.totalKits + current.totalProducts,
        action: "server_search",
        created_at: new Date().toISOString(),
      });
    } catch {
      // non-blocking
    }
  }

  const didYouMean =
    current.stepUsed === 1 &&
    current.confidenceLevel === "medium" &&
    current.correctedQuery
      ? current.correctedQuery
      : null;

  return {
    kits,
    products,
    suggestions: current.suggestions,
    totalKits: current.totalKits,
    totalProducts: current.totalProducts,
    intent,
    didYouMean,
    matchedIntentLabel: current.matchedIntentLabel,
    stepUsed: current.stepUsed,
    correctedQuery: current.correctedQuery,
    wasCorrected: current.wasCorrected,
    confidenceLevel: current.confidenceLevel,
    prefixUsed: current.prefixUsed,
    isFallback: current.isFallback,
  };
}
