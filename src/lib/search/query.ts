import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import type { Product } from "@/types/domain";
import { interpretSearchIntent, type SearchIntent } from "./intent";

export function normalizeSearchQuery(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, " ");
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp: number[] = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j]!;
      dp[j] =
        a[i - 1] === b[j - 1]
          ? prev
          : 1 + Math.min(prev, dp[j]!, dp[j - 1]!);
      prev = temp;
    }
  }
  return dp[n]!;
}

function scoreProductMatch(product: Product, tokens: string[]): number {
  const nameLower = product.name.toLowerCase();
  const brandLower = product.brand.toLowerCase();
  const tagsLower = (product.tags ?? []).map((t) => t.toLowerCase());
  const descLower = `${product.short_description} ${product.description}`.toLowerCase();
  const nameWords = nameLower.split(/[\s\-/()]+/).filter(Boolean);

  let score = 0;
  for (const tok of tokens) {
    if (nameLower.includes(tok)) score += 10;
    else if (tagsLower.some((t) => t.includes(tok))) score += 7;
    else if (brandLower.includes(tok)) score += 5;
    else if (descLower.includes(tok)) score += 3;
    else {
      // Fuzzy typo tolerance (e.g. "arduno" -> "arduino")
      const bestDist = nameWords.reduce(
        (min, w) => Math.min(min, levenshtein(tok, w)),
        99
      );
      if (tok.length >= 4 && bestDist <= 2) score += 6;
      else if (tagsLower.some((t) => levenshtein(tok, t) <= 2)) score += 5;
    }
  }
  return score;
}

export async function runSmartSearch({
  query,
  categorySlug,
  inStockOnly = false,
  limit = 24,
  logSearch = true,
}: {
  query: string;
  categorySlug?: string;
  inStockOnly?: boolean;
  limit?: number;
  logSearch?: boolean;
}): Promise<{
  products: Product[];
  intent: SearchIntent | null;
  didYouMean: string | null;
}> {
  const normalized = normalizeSearchQuery(query);
  if (!normalized || !isFirebaseAdminConfigured()) {
    return { products: [], intent: null, didYouMean: null };
  }

  const db = getAdminDb();

  // Check synonyms
  let expandedQuery = normalized;
  let didYouMean: string | null = null;
  const synSnap = await db.collection("search_synonyms").get();
  for (const doc of synSnap.docs) {
    const row = doc.data() as { term: string; synonyms: string[] };
    if (normalized === row.term.toLowerCase() && row.synonyms.length > 0) {
      expandedQuery = `${normalized} ${row.synonyms[0]}`;
      didYouMean = row.synonyms[0]!;
      break;
    }
  }

  const [prodSnap, catSnap] = await Promise.all([
    db.collection("products").where("is_active", "==", true).get(),
    db.collection("categories").get(),
  ]);

  const catSlugById = new Map(catSnap.docs.map((d) => [d.id, d.data().slug as string]));
  let allProducts = prodSnap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }));

  if (categorySlug) {
    allProducts = allProducts.filter((p) => p.category_id && catSlugById.get(p.category_id) === categorySlug);
  }
  if (inStockOnly) {
    allProducts = allProducts.filter((p) => p.stock_qty > 0);
  }

  const rankProducts = (tokens: string[], pool: Product[]) =>
    pool
      .map((p) => ({ p, score: scoreProductMatch(p, tokens) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score || b.p.stock_qty - a.p.stock_qty)
      .slice(0, limit)
      .map((x) => x.p);

  const tokens = expandedQuery.split(/\s+/).filter(Boolean);
  let results = rankProducts(tokens, allProducts);
  let intent: SearchIntent | null = null;

  if (results.length < 2) {
    intent = await interpretSearchIntent(normalized);
    if (intent && intent.keywords.length > 0) {
      const intentTokens = intent.keywords.join(" ").toLowerCase().split(/\s+/).filter(Boolean);
      const intentPool = intent.categorySlug
        ? allProducts.filter((p) => p.category_id && catSlugById.get(p.category_id) === intent!.categorySlug)
        : allProducts;
      const intentResults = rankProducts(intentTokens, intentPool.length > 0 ? intentPool : allProducts);
      if (intentResults.length > 0) results = intentResults;
    }
  }

  if (logSearch) {
    try {
      const { user } = await getCurrentUserAndProfile();
      await db.collection("search_logs").add({
        query: query.slice(0, 200),
        normalized_query: normalized.slice(0, 200),
        results_count: results.length,
        user_id: user?.id ?? null,
        created_at: new Date().toISOString(),
      });
    } catch {
      // non-blocking
    }
  }

  return { products: results, intent, didYouMean };
}
