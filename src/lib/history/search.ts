import {
  buildTrigrams,
  computePhoneticKey,
  damerauLevenshteinWeighted,
  trigramSimilarity,
} from "@/lib/search/typo";
import type { HistoryItemMeta } from "./types";

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s\-_/(),.+:;!?]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

function tokenMatchesText(queryToken: string, haystackLower: string, haystackTokens: string[]): number {
  if (haystackLower.includes(queryToken)) return 1.0;
  if (queryToken.length < 3) return 0;

  const qPhon = computePhoneticKey(queryToken);
  const qTri = buildTrigrams(queryToken);
  const maxDist = queryToken.length <= 5 ? 1.55 : 2.35;

  let best = 0;
  for (const hTok of haystackTokens) {
    if (Math.abs(hTok.length - queryToken.length) > 3) continue;
    const dist = damerauLevenshteinWeighted(queryToken, hTok);
    const maxLen = Math.max(queryToken.length, hTok.length, 1);
    const editSim = Math.max(0, 1 - dist / maxLen);
    const phonMatch = qPhon.length > 0 && qPhon === computePhoneticKey(hTok) ? 1 : 0;
    const triSim = trigramSimilarity(qTri, buildTrigrams(hTok));

    if (dist <= maxDist || (phonMatch === 1 && triSim >= 0.4 && dist <= maxDist + 1)) {
      const score = editSim * 0.55 + triSim * 0.3 + phonMatch * 0.15;
      if (score > best) best = score;
    }
  }
  return best;
}

/**
 * Typo-tolerant search across History item titles and summaries.
 * Reuses the shop search's weighted Damerau-Levenshtein, phonetic, and trigram primitives.
 */
export function filterHistoryItems(items: HistoryItemMeta[], rawQuery: string): HistoryItemMeta[] {
  const cleaned = rawQuery.trim().toLowerCase();
  if (!cleaned) return items;

  const queryTokens = tokenize(cleaned);
  if (queryTokens.length === 0) {
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(cleaned) ||
        item.summary.toLowerCase().includes(cleaned)
    );
  }

  const scored: Array<{ item: HistoryItemMeta; score: number }> = [];

  for (const item of items) {
    const titleLower = item.title.toLowerCase();
    const summaryLower = item.summary.toLowerCase();
    const combined = `${titleLower} ${summaryLower}`;

    if (combined.includes(cleaned)) {
      scored.push({
        item,
        score: titleLower.includes(cleaned) ? 2.0 : 1.4,
      });
      continue;
    }

    const titleTokens = tokenize(titleLower);
    const summaryTokens = tokenize(summaryLower);
    const allTokens = [...titleTokens, ...summaryTokens];

    let total = 0;
    let allMatched = true;
    for (const qTok of queryTokens) {
      const titleScore = tokenMatchesText(qTok, titleLower, titleTokens);
      const bestScore = Math.max(
        titleScore,
        tokenMatchesText(qTok, combined, allTokens) * 0.85
      );
      if (bestScore < 0.38) {
        allMatched = false;
        break;
      }
      total += bestScore;
    }

    if (allMatched && total > 0) {
      scored.push({ item, score: total / queryTokens.length });
    }
  }

  return scored
    .sort((a, b) => {
      if (Math.abs(b.score - a.score) > 0.05) return b.score - a.score;
      return b.item.updatedAt.localeCompare(a.item.updatedAt);
    })
    .map((entry) => entry.item);
}
