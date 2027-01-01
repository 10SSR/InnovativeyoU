import MiniSearch from "minisearch";
import type {
  KitAvailability,
  KitBadge,
  KitBadgeKey,
  KitBuildType,
  KitPerformanceTier,
  KitSizeClass,
  ProductAttributes,
  VerificationStatus,
  VerifiedMetric,
} from "@/types/domain";
import {
  BUILTIN_SYNONYMS,
  INTENT_RULES,
  SEARCH_CONFIG,
  SUPERLATIVE_BADGE_MAP,
  escapeRegex,
  sanitizeSearchQuery,
} from "./config";
import {
  buildSearchVocabulary,
  correctSearchQuery,
  findLongestMatchingPrefix,
  type SearchVocabulary,
} from "./typo";

export interface SearchKitItemSummary {
  productId: string;
  slug: string;
  name: string;
  sku: string;
  pricePaise: number;
  mrpPaise: number;
  gstRate: number;
  imageUrl: string | null;
  stockQty: number;
  quantity: number;
  isRequired: boolean;
}

export interface SearchIndexItem {
  id: string; // e.g. "kit:arduino-beginner-kit" or "product:arduino-uno-r3"
  entityId: string;
  type: "product" | "kit";
  slug: string;
  name: string;
  brand: string;
  sku: string;
  categorySlug: string;
  categoryName: string;
  tags: string[];
  tagsText: string;
  shortDescription: string;
  pricePaise: number;
  mrpPaise: number;
  priceVerified?: boolean;
  gstRate?: number;
  stockQty: number;
  inStock: boolean;
  imageUrl: string | null;
  ratingAvg: number;
  ratingCount: number;
  popularityScore: number;
  createdAt: string;
  // Kit fields
  level?: "beginner" | "intermediate" | "advanced";
  difficulty?: string;
  ageRange?: string;
  sizeClass?: KitSizeClass | ProductAttributes["size_class"];
  performanceTier?: KitPerformanceTier;
  projectType?: string;
  family?: string | null;
  buildType?: KitBuildType;
  suitabilityTags?: string[];
  branchTags?: string[];
  platform?: string | null;
  powerSource?: string | null;
  connectivity?: string[];
  availability?: KitAvailability;
  weightVerified?: boolean;
  verifiedMetrics?: Record<string, VerifiedMetric>;
  designGoals?: string[];
  badges?: KitBadge[];
  scaleClass?: string | null;
  driveType?: "2WD" | "4WD" | null;
  terrain?: string | null;
  completionLevel?: string | null;
  solderingRequired?: boolean;
  discountPercent?: number;
  itemCount?: number;
  estimatedBuildTime?: string | null;
  hasTutorial?: boolean;
  itemsSummary?: SearchKitItemSummary[];
  // Electrical & filterable fields
  componentRole?: string | null;
  voltageMin?: number | null;
  voltageMax?: number | null;
  logicLevelV?: number | null;
  interfaces?: string[];
  electricalVerified?: VerificationStatus | null;
  weightG?: number | null;
  attributes?: ProductAttributes | null;
}

export interface SearchFallbackConfig {
  kitIds: string[];
  productIds: string[];
}

export interface SearchIndexPayload {
  version: string;
  generatedAt: string;
  items: SearchIndexItem[];
  categories: { id: string; name: string; slug: string }[];
  synonyms: Record<string, string[]>;
  fallbackConfig?: SearchFallbackConfig;
}

export interface SearchSuggestion {
  label: string;
  query: string;
  categorySlug?: string;
}

export interface SearchResults {
  kits: SearchIndexItem[];
  products: SearchIndexItem[];
  suggestions: SearchSuggestion[];
  totalKits: number;
  totalProducts: number;
  matchedIntentLabel: string | null;
  matchedSuperlativeBadge?: KitBadgeKey | null;
  stepUsed: 1 | 2 | 3 | 4;
  correctedQuery: string | null;
  wasCorrected: boolean;
  confidence: number;
  confidenceLevel: "exact" | "high" | "medium" | "low";
  prefixUsed: string | null;
  needsStep2: boolean;
  isFallback: boolean;
}

export function createSearchEngine(items: SearchIndexItem[]): MiniSearch<SearchIndexItem> {
  const mini = new MiniSearch<SearchIndexItem>({
    idField: "id",
    fields: ["name", "tagsText", "sku", "brand", "categoryName", "projectType", "family", "shortDescription"],
    storeFields: ["id"],
    tokenize: (text) =>
      text
        .toLowerCase()
        .split(/[\s\-_/(),.+]+/)
        .filter(Boolean),
    processTerm: (term) => term.toLowerCase(),
  });
  mini.addAll(items);
  return mini;
}

function expandSynonymsAndIntent(
  normalized: string,
  extraSynonyms?: Record<string, string[]>
): { terms: string[]; intentLabel: string | null; suggestedCategory?: string } {
  const synMap = { ...BUILTIN_SYNONYMS, ...(extraSynonyms ?? {}) };
  const terms = new Set<string>([normalized]);
  let intentLabel: string | null = null;
  let suggestedCategory: string | undefined;

  for (const [key, list] of Object.entries(synMap)) {
    if (normalized.includes(key)) {
      for (const s of list) terms.add(s);
    }
  }

  for (const rule of INTENT_RULES) {
    if (rule.pattern.test(normalized)) {
      for (const kw of rule.keywords) terms.add(kw);
      intentLabel = rule.label;
      suggestedCategory = rule.suggestedCategory;
      break;
    }
  }

  return { terms: Array.from(terms), intentLabel, suggestedCategory };
}

function prefixMatches1or2Chars(items: SearchIndexItem[], qLower: string): SearchIndexItem[] {
  const prefixRe = new RegExp(`(^|[\\s\\-_/()])${escapeRegex(qLower)}`, "i");
  const scored: { item: SearchIndexItem; score: number }[] = [];

  for (const item of items) {
    let score = 0;
    if (item.name.toLowerCase().startsWith(qLower)) score += 12;
    else if (prefixRe.test(item.name)) score += 8;

    if (item.brand.toLowerCase().startsWith(qLower) || prefixRe.test(item.brand)) score += 6;
    if (item.categoryName.toLowerCase().startsWith(qLower) || prefixRe.test(item.categoryName)) score += 5;
    if (item.sku.toLowerCase().startsWith(qLower) || prefixRe.test(item.sku)) score += 6;
    if (item.tags.some((t) => t.toLowerCase().startsWith(qLower) || prefixRe.test(t))) score += 7;

    if (score > 0) {
      if (item.inStock) score *= SEARCH_CONFIG.inStockBoost;
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.item.popularityScore - a.item.popularityScore);
  return scored.map((s) => s.item);
}

const vocabularyCache = new WeakMap<SearchIndexItem[], SearchVocabulary>();

export function getOrBuildVocabulary(
  items: SearchIndexItem[],
  categories?: { id: string; name: string; slug: string }[],
  synonyms?: Record<string, string[]>
): SearchVocabulary {
  const cached = vocabularyCache.get(items);
  if (cached) return cached;
  const vocab = buildSearchVocabulary(items, categories ?? [], synonyms);
  vocabularyCache.set(items, vocab);
  return vocab;
}

export const EMPTY_SEARCH_RESULTS: SearchResults = {
  kits: [],
  products: [],
  suggestions: [],
  totalKits: 0,
  totalProducts: 0,
  matchedIntentLabel: null,
  matchedSuperlativeBadge: null,
  stepUsed: 1,
  correctedQuery: null,
  wasCorrected: false,
  confidence: 0,
  confidenceLevel: "exact",
  prefixUsed: null,
  needsStep2: false,
  isFallback: false,
};

export function getStep4FallbackResults(
  items: SearchIndexItem[],
  categories: { id: string; name: string; slug: string }[] = [],
  fallbackConfig?: SearchFallbackConfig,
  kitLimit: number = SEARCH_CONFIG.pageLimits.kits,
  productLimit: number = SEARCH_CONFIG.pageLimits.products,
  needsStep2 = false
): SearchResults {
  const curatedKitSet = new Set(fallbackConfig?.kitIds ?? []);
  const curatedProdSet = new Set(fallbackConfig?.productIds ?? []);

  const allKits = items
    .filter((i) => i.type === "kit")
    .sort((a, b) => {
      const aCurated = curatedKitSet.has(a.entityId) || curatedKitSet.has(a.slug) ? 1 : 0;
      const bCurated = curatedKitSet.has(b.entityId) || curatedKitSet.has(b.slug) ? 1 : 0;
      if (aCurated !== bCurated) return bCurated - aCurated;

      const aBeg = a.level === "beginner" ? 1 : 0;
      const bBeg = b.level === "beginner" ? 1 : 0;
      const aScore = a.popularityScore * (a.inStock ? 1.2 : 0.7) + aBeg * 120;
      const bScore = b.popularityScore * (b.inStock ? 1.2 : 0.7) + bBeg * 120;
      if (aScore !== bScore) return bScore - aScore;
      return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
    });

  const allProducts = items
    .filter((i) => i.type === "product")
    .sort((a, b) => {
      const aCurated = curatedProdSet.has(a.entityId) || curatedProdSet.has(a.slug) ? 1 : 0;
      const bCurated = curatedProdSet.has(b.entityId) || curatedProdSet.has(b.slug) ? 1 : 0;
      if (aCurated !== bCurated) return bCurated - aCurated;

      const aScore = a.popularityScore * (a.inStock ? 1.2 : 0.7);
      const bScore = b.popularityScore * (b.inStock ? 1.2 : 0.7);
      if (aScore !== bScore) return bScore - aScore;
      return (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
    });

  const suggestions: SearchSuggestion[] = categories.slice(0, 3).map((cat) => ({
    label: `Browse ${cat.name}`,
    query: cat.name,
    categorySlug: cat.slug,
  }));

  return {
    kits: allKits.slice(0, kitLimit),
    products: allProducts.slice(0, productLimit),
    suggestions,
    totalKits: allKits.length,
    totalProducts: allProducts.length,
    matchedIntentLabel: null,
    matchedSuperlativeBadge: null,
    stepUsed: 4,
    correctedQuery: null,
    wasCorrected: false,
    confidence: 0,
    confidenceLevel: "low",
    prefixUsed: null,
    needsStep2,
    isFallback: true,
  };
}

function executeMiniSearchQuery(
  engine: MiniSearch<SearchIndexItem>,
  itemById: Map<string, SearchIndexItem>,
  qLower: string,
  options?: {
    categories?: { id: string; name: string; slug: string }[];
    synonyms?: Record<string, string[]>;
    fuzzy?: boolean | number;
    allowOrFallback?: boolean;
  }
): {
  ranked: SearchIndexItem[];
  intentLabel: string | null;
  suggestedCategory?: string;
  matchedSuperlativeBadge: KitBadgeKey | null;
} {
  const { terms, intentLabel, suggestedCategory } = expandSynonymsAndIntent(
    qLower,
    options?.synonyms
  );

  let matchedSuperlativeBadge: KitBadgeKey | null = null;
  for (const rule of SUPERLATIVE_BADGE_MAP) {
    if (rule.pattern.test(qLower)) {
      matchedSuperlativeBadge = rule.badgeKey;
      break;
    }
  }

  const fuzzyOpt = options?.fuzzy ?? SEARCH_CONFIG.fuzzyTolerance;
  const scoreMap = new Map<string, number>();

  terms.forEach((term, idx) => {
    const isPrimary = idx === 0;
    const hits = engine.search(term, {
      prefix: true,
      fuzzy: fuzzyOpt,
      combineWith: isPrimary ? "AND" : "OR",
      boost: SEARCH_CONFIG.weights,
    });
    for (const hit of hits) {
      const weight = isPrimary ? 1.0 : 0.65;
      const prev = scoreMap.get(hit.id) ?? 0;
      scoreMap.set(hit.id, Math.max(prev, hit.score * weight));
    }

    if ((options?.allowOrFallback ?? true) && isPrimary && term.includes(" ")) {
      const orHits = engine.search(term, {
        prefix: true,
        fuzzy: fuzzyOpt,
        combineWith: "OR",
        boost: SEARCH_CONFIG.weights,
      });
      for (const hit of orHits) {
        const prev = scoreMap.get(hit.id) ?? 0;
        scoreMap.set(hit.id, Math.max(prev, hit.score * 0.55));
      }
    }
  });

  const ranked = Array.from(scoreMap.entries())
    .map(([id, score]) => {
      const item = itemById.get(id);
      if (!item) return null;
      let finalScore = item.inStock ? score * SEARCH_CONFIG.inStockBoost : score * 0.85;
      if (
        item.type === "kit" &&
        matchedSuperlativeBadge &&
        item.badges?.some((b) => b.key === matchedSuperlativeBadge && b.verified)
      ) {
        finalScore *= 2.5;
      }
      return { item, finalScore };
    })
    .filter((x): x is { item: SearchIndexItem; finalScore: number } => Boolean(x))
    .sort((a, b) => b.finalScore - a.finalScore || b.item.popularityScore - a.item.popularityScore)
    .map((x) => x.item);

  return { ranked, intentLabel, suggestedCategory, matchedSuperlativeBadge };
}

export function runLocalSearch(
  engine: MiniSearch<SearchIndexItem>,
  items: SearchIndexItem[],
  rawQuery: string,
  options?: {
    categories?: { id: string; name: string; slug: string }[];
    synonyms?: Record<string, string[]>;
    vocabulary?: SearchVocabulary;
    fallbackConfig?: SearchFallbackConfig;
    kitLimit?: number;
    productLimit?: number;
    bypassTypoCorrection?: boolean;
    fallbackOnEmpty?: boolean;
  }
): SearchResults {
  const cleaned = sanitizeSearchQuery(rawQuery);
  const qLower = cleaned.toLowerCase();
  const kitLimit: number = options?.kitLimit ?? SEARCH_CONFIG.pageLimits.kits;
  const productLimit: number = options?.productLimit ?? SEARCH_CONFIG.pageLimits.products;

  if (!qLower) {
    if (options?.fallbackOnEmpty) {
      return getStep4FallbackResults(
        items,
        options?.categories,
        options?.fallbackConfig,
        kitLimit,
        productLimit,
        false
      );
    }
    return {
      kits: [],
      products: [],
      suggestions: [],
      totalKits: 0,
      totalProducts: 0,
      matchedIntentLabel: null,
      matchedSuperlativeBadge: null,
      stepUsed: 1,
      correctedQuery: null,
      wasCorrected: false,
      confidence: 0,
      confidenceLevel: "exact",
      prefixUsed: null,
      needsStep2: false,
      isFallback: false,
    };
  }

  // Symbol-only / non-alphanumeric queries (e.g. "???") -> Step 4 immediately
  if (!/[a-z0-9]/i.test(qLower)) {
    return getStep4FallbackResults(
      items,
      options?.categories,
      options?.fallbackConfig,
      kitLimit,
      productLimit,
      false
    );
  }

  const itemById = new Map(items.map((i) => [i.id, i]));

  // 1-2 character rule: prefix matching only (unless exact synonym key like "f1"), NO fuzzy matching
  const hasExactSynonym = Boolean(BUILTIN_SYNONYMS[qLower] || options?.synonyms?.[qLower]);
  if (qLower.length < SEARCH_CONFIG.minFuzzyLength && !hasExactSynonym) {
    const matched = prefixMatches1or2Chars(items, qLower);
    if (matched.length === 0 && options?.fallbackOnEmpty) {
      return getStep4FallbackResults(
        items,
        options?.categories,
        options?.fallbackConfig,
        kitLimit,
        productLimit,
        false
      );
    }
    const allKits = matched.filter((i) => i.type === "kit");
    const allProducts = matched.filter((i) => i.type === "product");
    const suggestions = buildSuggestions(qLower, options?.categories ?? [], matched);
    return {
      kits: allKits.slice(0, kitLimit),
      products: allProducts.slice(0, productLimit),
      suggestions: suggestions.slice(0, SEARCH_CONFIG.dropdownLimits.suggestions),
      totalKits: allKits.length,
      totalProducts: allProducts.length,
      matchedIntentLabel: null,
      matchedSuperlativeBadge: null,
      stepUsed: 1,
      correctedQuery: null,
      wasCorrected: false,
      confidence: 1,
      confidenceLevel: "exact",
      prefixUsed: null,
      needsStep2: false,
      isFallback: false,
    };
  }

  const vocab =
    options?.vocabulary ??
    getOrBuildVocabulary(items, options?.categories, options?.synonyms);

  // Bypass typo correction ("Search instead for '<original>'")
  if (options?.bypassTypoCorrection) {
    const literal = executeMiniSearchQuery(engine, itemById, qLower, {
      categories: options?.categories,
      synonyms: options?.synonyms,
      fuzzy: false,
      allowOrFallback: true,
    });
    if (literal.ranked.length > 0) {
      const allKits = literal.ranked.filter((i) => i.type === "kit");
      const allProducts = literal.ranked.filter((i) => i.type === "product");
      const suggestions = buildSuggestions(
        qLower,
        options?.categories ?? [],
        literal.ranked,
        literal.suggestedCategory,
        literal.intentLabel
      );
      return {
        kits: allKits.slice(0, kitLimit),
        products: allProducts.slice(0, productLimit),
        suggestions: suggestions.slice(0, SEARCH_CONFIG.dropdownLimits.suggestions),
        totalKits: allKits.length,
        totalProducts: allProducts.length,
        matchedIntentLabel: literal.intentLabel,
        matchedSuperlativeBadge: literal.matchedSuperlativeBadge,
        stepUsed: 1,
        correctedQuery: null,
        wasCorrected: false,
        confidence: 1,
        confidenceLevel: "exact",
        prefixUsed: null,
        needsStep2: false,
        isFallback: false,
      };
    }
  } else {
    // STEP 1: Local typo correction + vocabulary + synonyms + intent
    const correction = correctSearchQuery(qLower, vocab);
    const searchQuery = correction.correctedQuery || qLower;

    if (correction.confidenceLevel !== "low") {
      const step1 = executeMiniSearchQuery(engine, itemById, searchQuery, {
        categories: options?.categories,
        synonyms: options?.synonyms,
      });

      if (step1.ranked.length > 0) {
        const allKits = step1.ranked.filter((i) => i.type === "kit");
        const allProducts = step1.ranked.filter((i) => i.type === "product");
        const suggestions = buildSuggestions(
          searchQuery,
          options?.categories ?? [],
          step1.ranked,
          step1.suggestedCategory,
          step1.intentLabel
        );
        return {
          kits: allKits.slice(0, kitLimit),
          products: allProducts.slice(0, productLimit),
          suggestions: suggestions.slice(0, SEARCH_CONFIG.dropdownLimits.suggestions),
          totalKits: allKits.length,
          totalProducts: allProducts.length,
          matchedIntentLabel: step1.intentLabel,
          matchedSuperlativeBadge: step1.matchedSuperlativeBadge,
          stepUsed: 1,
          correctedQuery: correction.wasCorrected ? correction.correctedQuery : null,
          wasCorrected: correction.wasCorrected,
          confidence: correction.confidence,
          confidenceLevel: correction.confidenceLevel,
          prefixUsed: null,
          needsStep2: false,
          isFallback: false,
        };
      }
    }
  }

  // STEP 3: Real first letters (longest prefix >= 3 chars matching real vocabulary words)
  // Note: needsStep2 is set to true so callers know Step 1 was not confident / had no match
  const prefix = findLongestMatchingPrefix(qLower, vocab, SEARCH_CONFIG.step3MinPrefixLength);
  if (prefix) {
    const step3 = executeMiniSearchQuery(engine, itemById, prefix, {
      categories: options?.categories,
      synonyms: options?.synonyms,
      fuzzy: false,
    });
    if (step3.ranked.length > 0) {
      const allKits = step3.ranked.filter((i) => i.type === "kit");
      const allProducts = step3.ranked.filter((i) => i.type === "product");
      const suggestions = buildSuggestions(
        prefix,
        options?.categories ?? [],
        step3.ranked,
        step3.suggestedCategory,
        step3.intentLabel
      );
      return {
        kits: allKits.slice(0, kitLimit),
        products: allProducts.slice(0, productLimit),
        suggestions: suggestions.slice(0, SEARCH_CONFIG.dropdownLimits.suggestions),
        totalKits: allKits.length,
        totalProducts: allProducts.length,
        matchedIntentLabel: step3.intentLabel,
        matchedSuperlativeBadge: step3.matchedSuperlativeBadge,
        stepUsed: 3,
        correctedQuery: null,
        wasCorrected: false,
        confidence: 0.3,
        confidenceLevel: "low",
        prefixUsed: prefix,
        needsStep2: true,
        isFallback: false,
      };
    }
  }

  // STEP 4: Kits as the last resort (never empty!)
  return getStep4FallbackResults(
    items,
    options?.categories,
    options?.fallbackConfig,
    kitLimit,
    productLimit,
    true
  );
}

function buildSuggestions(
  qLower: string,
  categories: { id: string; name: string; slug: string }[],
  matched: SearchIndexItem[],
  suggestedCategory?: string,
  intentLabel?: string | null
): SearchSuggestion[] {
  const out: SearchSuggestion[] = [];
  const seen = new Set<string>();

  if (intentLabel && suggestedCategory) {
    out.push({
      label: intentLabel,
      query: qLower,
      categorySlug: suggestedCategory,
    });
    seen.add(intentLabel.toLowerCase());
  }

  for (const cat of categories) {
    if (cat.name.toLowerCase().includes(qLower) || cat.slug.includes(qLower)) {
      const label = `In ${cat.name}`;
      if (!seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase());
        out.push({ label, query: cat.name, categorySlug: cat.slug });
      }
    }
  }

  // Add top matched category if we still have room
  for (const item of matched.slice(0, 6)) {
    if (out.length >= 3) break;
    if (item.categoryName && item.categorySlug) {
      const label = `${item.categoryName}`;
      if (!seen.has(label.toLowerCase())) {
        seen.add(label.toLowerCase());
        out.push({ label: `Browse ${item.categoryName}`, query: item.categoryName, categorySlug: item.categorySlug });
      }
    }
  }

  return out.slice(0, 3);
}

export interface HighlightSegment {
  text: string;
  matched: boolean;
}

export function getHighlightSegments(text: string, query: string): HighlightSegment[] {
  const cleaned = sanitizeSearchQuery(query);
  if (!cleaned) return [{ text, matched: false }];

  const tokens = cleaned
    .split(/\s+/)
    .filter((t) => t.length >= 1)
    .map(escapeRegex);

  if (tokens.length === 0) return [{ text, matched: false }];

  const regex = new RegExp(`(${tokens.join("|")})`, "gi");
  const parts = text.split(regex);
  return parts
    .filter((p) => p.length > 0)
    .map((part) => ({
      text: part,
      matched: regex.test(part) || tokens.some((t) => new RegExp(`^${t}$`, "i").test(part)),
    }));
}
