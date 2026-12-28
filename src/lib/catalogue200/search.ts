import { CATALOGUE_200 } from "./index";
import type { CatalogueEntry } from "./types";

function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + cost);
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

function similarity(a: string, b: string): number {
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return 1 - levenshtein(a, b) / maxLen;
}

export interface CatalogueSearchHit {
  entry: CatalogueEntry;
  score: number;
  matchedOn: string;
}

/**
 * Typo-tolerant alias search across all 200 entries.
 * Never returns trademark logos — only matches our original entries via searchAliases.
 */
export function searchCatalogue200(query: string, limit = 20): CatalogueSearchHit[] {
  const q = norm(query);
  if (!q) {
    return CATALOGUE_200.slice(0, limit).map((entry) => ({
      entry,
      score: 1,
      matchedOn: entry.displayName,
    }));
  }

  const qTokens = q.split(" ").filter((w) => w.length >= 2);
  const hits: CatalogueSearchHit[] = [];

  for (const entry of CATALOGUE_200) {
    const candidates = [entry.displayName, ...entry.searchAliases, entry.categoryLabel];
    let bestScore = 0;
    let matchedOn = entry.displayName;

    for (const raw of candidates) {
      const c = norm(raw);
      if (c === q) {
        bestScore = 1.0;
        matchedOn = raw;
        break;
      }
      if (c.includes(q) && q.length >= 3) {
        const s = Math.max(0.84, 0.94 - (c.length - q.length) * 0.006);
        if (s > bestScore) {
          bestScore = s;
          matchedOn = raw;
        }
      } else if (q.includes(c) && c.length >= 4) {
        const s = 0.72 + Math.min(0.12, c.length / q.length * 0.14);
        if (s > bestScore) {
          bestScore = s;
          matchedOn = raw;
        }
      }
      const sim = similarity(q, c);
      if (sim > bestScore) {
        bestScore = sim;
        matchedOn = raw;
      }
      // Token-level fuzzy match handles "red mustng 6 wheels" or "bugati veyrn"
      if (qTokens.length > 0) {
        const cTokens = c.split(" ").filter((w) => w.length >= 2);
        let tokenHitSum = 0;
        for (const qt of qTokens) {
          let bestT = 0;
          for (const ct of cTokens) {
            if (qt === ct) bestT = 1;
            else bestT = Math.max(bestT, similarity(qt, ct));
          }
          if (bestT >= 0.72) tokenHitSum += bestT;
        }
        const tScore = (tokenHitSum / Math.max(cTokens.length, 1)) * 0.86;
        if (tScore > bestScore) {
          bestScore = tScore;
          matchedOn = raw;
        }
      }
    }

    if (bestScore >= 0.48) {
      hits.push({ entry, score: Number(bestScore.toFixed(3)), matchedOn });
    }
  }

  return hits.sort((a, b) => b.score - a.score || a.entry.index - b.entry.index).slice(0, limit);
}

export interface IdeaCatalogueMatch {
  kind: "good" | "partial" | "none";
  entry: CatalogueEntry | null;
  score: number;
  residualDiff: string;
}

/**
 * Classifies an incoming Studio prompt against the 200-design catalogue:
 * - "good" (>= 0.80): open instantly with ZERO AI cost.
 * - "partial" (0.52..0.79): use entry as base + apply residual differences ("red Mustang with 6 wheels").
 * - "none": fall back to freeform Studio pipeline.
 */
export function matchIdeaToCatalogue(idea: string): IdeaCatalogueMatch {
  const top = searchCatalogue200(idea, 1)[0];
  if (!top) return { kind: "none", entry: null, score: 0, residualDiff: idea };

  const qNorm = norm(idea);
  const hasModifier = /\b(red|blue|black|white|green|yellow|silver|matte|wider|longer|bigger|smaller|6\s*wheels?|remove|add|with\s+\w+)\b/i.test(qNorm);

  if (top.score >= 0.8 && !hasModifier) {
    return { kind: "good", entry: top.entry, score: top.score, residualDiff: "" };
  }
  if (top.score >= 0.52) {
    return { kind: "partial", entry: top.entry, score: top.score, residualDiff: idea };
  }
  return { kind: "none", entry: null, score: top.score, residualDiff: idea };
}
