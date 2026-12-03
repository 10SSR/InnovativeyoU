import {
  BUILTIN_SYNONYMS,
  QWERTY_NEIGHBORS,
  SEARCH_CONFIG,
  TECHNICAL_VOCABULARY,
  sanitizeSearchQuery,
} from "./config";
import type { SearchIndexItem } from "./engine";

export interface VocabularyEntry {
  term: string;
  normalized: string;
  phonetic: string;
  trigrams: string[];
  itemCount: number;
  popularityNorm: number;
  isModelCode: boolean;
  coOccurring: Set<string>;
}

export interface SearchVocabulary {
  entries: Map<string, VocabularyEntry>;
  entriesList: VocabularyEntry[];
  modelCodes: VocabularyEntry[];
  phrases: Set<string>;
  maxPopularity: number;
}

export interface TypoCorrectionResult {
  originalQuery: string;
  correctedQuery: string;
  wasCorrected: boolean;
  confidence: number;
  confidenceLevel: "exact" | "high" | "medium" | "low";
  unmatchedTokens: string[];
}

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "for",
  "to",
  "with",
  "and",
  "or",
  "of",
  "in",
  "on",
  "by",
  "is",
  "are",
  "how",
  "do",
  "i",
  "my",
  "me",
  "can",
  "you",
]);

function tokenizeText(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[\s\-_/(),.+:;!?]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);
}

export function computePhoneticKey(word: string): string {
  const clean = word.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!clean) return "";
  if (/^\d+$/.test(clean)) return clean;

  let s = clean
    .replace(/^kn/, "n")
    .replace(/^wr/, "r")
    .replace(/^wh/, "w")
    .replace(/ph/g, "f")
    .replace(/ck/g, "k")
    .replace(/qu/g, "kw")
    .replace(/q/g, "k")
    .replace(/x/g, "ks")
    .replace(/z/g, "s")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/c/g, "k")
    .replace(/tion/g, "shn")
    .replace(/sion/g, "shn")
    .replace(/oo/g, "u")
    .replace(/ee/g, "i");

  // Collapse consecutive duplicate characters
  let deduped = "";
  for (let i = 0; i < s.length; i++) {
    if (i === 0 || s[i] !== s[i - 1]) {
      deduped += s[i];
    }
  }
  s = deduped;

  if (s.length <= 2) return s;
  // Keep first char, drop interior vowels (a, e, i, o, u, y)
  const first = s[0]!;
  const rest = s.slice(1).replace(/[aeiouy]/g, "");
  return (first + rest).slice(0, 10);
}

export function buildTrigrams(word: string): string[] {
  const padded = `  ${word.toLowerCase()}  `;
  const grams: string[] = [];
  for (let i = 0; i <= padded.length - 3; i++) {
    grams.push(padded.slice(i, i + 3));
  }
  return grams;
}

export function trigramSimilarity(aGrams: string[], bGrams: string[]): number {
  if (aGrams.length === 0 || bGrams.length === 0) return 0;
  const bSet = new Set(bGrams);
  let intersection = 0;
  for (const g of aGrams) {
    if (bSet.has(g)) intersection += 1;
  }
  return (2 * intersection) / (aGrams.length + bGrams.length);
}

function isKeyboardNeighbor(a: string, b: string): boolean {
  const neighbors = QWERTY_NEIGHBORS[a];
  return Boolean(neighbors && neighbors.includes(b));
}

export function damerauLevenshteinWeighted(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = 0; i <= m; i++) dp[i]![0] = i;
  for (let j = 0; j <= n; j++) dp[0]![j] = j;

  const subNeighborCost = SEARCH_CONFIG.typoWeights.keyboardNeighborSubCost;
  const transCost = SEARCH_CONFIG.typoWeights.transpositionCost;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const ca = a[i - 1]!;
      const cb = b[j - 1]!;
      const subCost = ca === cb ? 0 : isKeyboardNeighbor(ca, cb) ? subNeighborCost : 1;

      let best = Math.min(
        dp[i - 1]![j]! + 1, // deletion
        dp[i]![j - 1]! + 1, // insertion
        dp[i - 1]![j - 1]! + subCost // substitution
      );

      if (i > 1 && j > 1 && ca === b[j - 2] && a[i - 2] === cb) {
        best = Math.min(best, dp[i - 2]![j - 2]! + transCost);
      }

      dp[i]![j] = best;
    }
  }

  return dp[m]![n]!;
}

export function buildSearchVocabulary(
  items: SearchIndexItem[],
  categories: { id: string; name: string; slug: string }[] = [],
  extraSynonyms?: Record<string, string[]>
): SearchVocabulary {
  const entries = new Map<string, VocabularyEntry>();
  const phrases = new Set<string>();
  let maxPopularity = 1;

  for (const item of items) {
    if (item.popularityScore > maxPopularity) {
      maxPopularity = item.popularityScore;
    }
  }

  const addTerm = (rawTerm: string, popWeight: number, countItem: boolean, coTerms?: string[]) => {
    const norm = rawTerm.toLowerCase().trim();
    if (!norm || norm.length < 2) return;
    if (STOP_WORDS.has(norm)) return;

    let entry = entries.get(norm);
    if (!entry) {
      entry = {
        term: norm,
        normalized: norm,
        phonetic: computePhoneticKey(norm),
        trigrams: buildTrigrams(norm),
        itemCount: 0,
        popularityNorm: 0,
        isModelCode: /[0-9]/.test(norm) || norm.includes("-"),
        coOccurring: new Set<string>(),
      };
      entries.set(norm, entry);
    }

    if (countItem) {
      entry.itemCount += 1;
    }
    entry.popularityNorm = Math.max(entry.popularityNorm, popWeight);
    if (coTerms) {
      for (const ct of coTerms) {
        if (ct !== norm && !STOP_WORDS.has(ct)) {
          entry.coOccurring.add(ct);
        }
      }
    }
  };

  for (const item of items) {
    const popNorm = Math.min(1, Math.max(0.1, item.popularityScore / maxPopularity));
    const itemTokens = new Set<string>([
      ...tokenizeText(item.name),
      ...tokenizeText(item.brand),
      ...tokenizeText(item.categoryName),
      ...tokenizeText(item.projectType ?? ""),
      ...tokenizeText(item.family ?? ""),
      ...tokenizeText(item.sku),
      ...item.tags.flatMap((t) => tokenizeText(t)),
    ]);

    const tokenList = Array.from(itemTokens);
    for (const tok of tokenList) {
      addTerm(tok, popNorm, true, tokenList);
    }

    // Add full SKU / hyphenated model codes (e.g. "hc-sr04", "iyou-mcu-001")
    if (item.sku) {
      addTerm(item.sku.toLowerCase(), popNorm, true, tokenList);
    }
    for (const tag of item.tags) {
      const tLow = tag.toLowerCase().trim();
      if (tLow.includes(" ")) {
        phrases.add(tLow);
      } else if (tLow.includes("-")) {
        addTerm(tLow, popNorm, true, tokenList);
      }
    }
  }

  for (const cat of categories) {
    const tokens = tokenizeText(cat.name);
    for (const tok of tokens) {
      addTerm(tok, 0.5, false, tokens);
    }
  }

  for (const tech of TECHNICAL_VOCABULARY) {
    if (tech.includes(" ")) {
      phrases.add(tech.toLowerCase());
      for (const tok of tokenizeText(tech)) {
        addTerm(tok, 0.35, false);
      }
    } else {
      addTerm(tech, 0.35, false);
    }
  }

  const allSynonyms = { ...BUILTIN_SYNONYMS, ...(extraSynonyms ?? {}) };
  for (const [key, list] of Object.entries(allSynonyms)) {
    const kLow = key.toLowerCase().trim();
    if (kLow.includes(" ")) phrases.add(kLow);
    else addTerm(kLow, 0.4, false);

    for (const syn of list) {
      const sLow = syn.toLowerCase().trim();
      if (sLow.includes(" ")) phrases.add(sLow);
      else addTerm(sLow, 0.35, false);
    }
  }

  const entriesList = Array.from(entries.values());
  const modelCodes = entriesList.filter((e) => e.isModelCode);

  return {
    entries,
    entriesList,
    modelCodes,
    phrases,
    maxPopularity,
  };
}

interface CandidateMatch {
  term: string;
  score: number;
  isExact: boolean;
}

function scoreSingleToken(
  token: string,
  vocab: SearchVocabulary,
  otherTokens: string[]
): CandidateMatch | null {
  const exact = vocab.entries.get(token);
  if (exact) {
    return { term: exact.term, score: 1.0, isExact: true };
  }

  // Keep pure numbers untouched (e.g. "32", "12")
  if (/^\d+$/.test(token)) {
    return { term: token, score: 0.9, isExact: true };
  }

  // If token looks like a model code (has digits or hyphen, e.g. "hcsr04", "esp32s"),
  // check hyphen-stripped match first against model codes
  const stripped = token.replace(/[-_]/g, "");
  if (/[0-9]/.test(token)) {
    for (const mc of vocab.modelCodes) {
      if (mc.term.replace(/[-_]/g, "") === stripped) {
        return { term: mc.term, score: 0.96, isExact: false };
      }
    }
  }

  const tokenPhonetic = computePhoneticKey(token);
  const tokenGrams = buildTrigrams(token);
  const maxDist =
    token.length <= SEARCH_CONFIG.editDistanceLimits.shortMaxLen
      ? SEARCH_CONFIG.editDistanceLimits.shortMaxDist + 0.15
      : SEARCH_CONFIG.editDistanceLimits.longMaxDist + 0.25;

  const w = SEARCH_CONFIG.typoWeights;
  let best: CandidateMatch | null = null;

  for (const entry of vocab.entriesList) {
    // Quick length filter to keep per-keystroke latency well under 50ms
    const lenDiff = Math.abs(entry.term.length - token.length);
    if (lenDiff > 3) continue;

    // First-letter mismatch is still allowed (e.g. "mikrocontroller", "arduno"),
    // but skip if length diff > 2 for short tokens
    if (token.length <= 4 && lenDiff > 2) continue;

    const dist = damerauLevenshteinWeighted(token, entry.term);
    const phoneticMatch = tokenPhonetic.length > 0 && tokenPhonetic === entry.phonetic ? 1 : 0;
    const triSim = trigramSimilarity(tokenGrams, entry.trigrams);

    // Gate: must be within edit distance limit OR strong phonetic + trigram match
    if (dist > maxDist && !(phoneticMatch === 1 && triSim >= 0.45 && dist <= maxDist + 1.1)) {
      continue;
    }

    const maxLen = Math.max(token.length, entry.term.length, 1);
    const editSim = Math.max(0, 1 - dist / maxLen);

    let contextHit = 0;
    for (const other of otherTokens) {
      if (other !== token && entry.coOccurring.has(other)) {
        contextHit = 1;
        break;
      }
    }

    const itemCountScore = Math.min(1, entry.itemCount / 5);
    const rawScore =
      w.editDistance * editSim +
      w.phonetic * phoneticMatch +
      w.trigram * triSim +
      w.popularity * entry.popularityNorm +
      w.resultCount * itemCountScore +
      w.contextCoOccurrenceBoost * contextHit;

    // Clamp to [0, 0.98] for non-exact matches
    const score = Math.min(0.98, Math.max(0, rawScore));

    if (!best || score > best.score) {
      best = { term: entry.term, score, isExact: false };
    }
  }

  return best;
}

function trySplitToken(
  token: string,
  vocab: SearchVocabulary
): { terms: string[]; score: number } | null {
  if (token.length < 6) return null;
  let best: { terms: string[]; score: number } | null = null;

  for (let i = 2; i <= token.length - 2; i++) {
    const left = token.slice(0, i);
    const right = token.slice(i);
    if (left.length < 2 || right.length < 2) continue;

    const leftMatch = vocab.entries.get(left)
      ? { term: left, score: 1.0 }
      : left.length >= 4
        ? scoreSingleToken(left, vocab, [right])
        : null;
    if (!leftMatch || leftMatch.score < 0.72) continue;

    const rightMatch = vocab.entries.get(right)
      ? { term: right, score: 1.0 }
      : right.length >= 4
        ? scoreSingleToken(right, vocab, [left])
        : null;
    if (!rightMatch || rightMatch.score < 0.72) continue;

    const combinedScore = Math.min(0.95, (leftMatch.score + rightMatch.score) / 2 - 0.03);
    if (!best || combinedScore > best.score) {
      best = { terms: [leftMatch.term, rightMatch.term], score: combinedScore };
    }
  }

  return best;
}

export function correctSearchQuery(
  rawQuery: string,
  vocab: SearchVocabulary
): TypoCorrectionResult {
  const cleaned = sanitizeSearchQuery(rawQuery);
  const qLower = cleaned.toLowerCase();

  if (!qLower || qLower.length < SEARCH_CONFIG.minFuzzyLength) {
    return {
      originalQuery: cleaned,
      correctedQuery: qLower,
      wasCorrected: false,
      confidence: qLower ? 1.0 : 0,
      confidenceLevel: "exact",
      unmatchedTokens: [],
    };
  }

  const rawTokens = qLower.split(/\s+/).filter(Boolean);
  if (rawTokens.length === 0) {
    return {
      originalQuery: cleaned,
      correctedQuery: "",
      wasCorrected: false,
      confidence: 0,
      confidenceLevel: "low",
      unmatchedTokens: [],
    };
  }

  // Step A: Try joining adjacent tokens (e.g. "micro controller" -> "microcontroller", "wi fi" -> "wifi", "esp 32" -> "esp32")
  const mergedTokens: string[] = [];
  const mergedScores: number[] = [];
  let i = 0;
  while (i < rawTokens.length) {
    const cur = rawTokens[i]!;
    const next = rawTokens[i + 1];
    if (next && !STOP_WORDS.has(cur) && !STOP_WORDS.has(next)) {
      const joined = cur + next;
      const exactJoined = vocab.entries.get(joined);
      if (exactJoined) {
        mergedTokens.push(exactJoined.term);
        mergedScores.push(0.96);
        i += 2;
        continue;
      }
      // Fuzzy check on joined form only if neither half is a strong standalone exact match (or e.g. "micro controler")
      if (!vocab.entries.has(cur) || !vocab.entries.has(next)) {
        const joinedMatch = scoreSingleToken(joined, vocab, rawTokens);
        if (joinedMatch && joinedMatch.score >= 0.78) {
          mergedTokens.push(joinedMatch.term);
          mergedScores.push(joinedMatch.score);
          i += 2;
          continue;
        }
      }
    }
    mergedTokens.push(cur);
    mergedScores.push(-1);
    i += 1;
  }

  // Step B: Correct each token (or split compound words like "linefollower", "dcmotor")
  const correctedTokens: string[] = [];
  const tokenConfidences: number[] = [];
  const unmatchedTokens: string[] = [];

  for (let idx = 0; idx < mergedTokens.length; idx++) {
    const tok = mergedTokens[idx]!;
    const preScore = mergedScores[idx]!;

    if (preScore >= 0) {
      correctedTokens.push(tok);
      tokenConfidences.push(preScore);
      continue;
    }

    if (STOP_WORDS.has(tok)) {
      correctedTokens.push(tok);
      tokenConfidences.push(0.85);
      continue;
    }

    const single = scoreSingleToken(tok, vocab, mergedTokens);
    if (single && single.isExact) {
      correctedTokens.push(single.term);
      tokenConfidences.push(single.score);
      continue;
    }

    const split = trySplitToken(tok, vocab);
    if (split && (!single || split.score > single.score)) {
      correctedTokens.push(...split.terms);
      tokenConfidences.push(split.score);
      continue;
    }

    if (single && single.score >= SEARCH_CONFIG.confidenceThresholds.low) {
      correctedTokens.push(single.term);
      tokenConfidences.push(single.score);
    } else {
      correctedTokens.push(tok);
      tokenConfidences.push(single ? single.score : 0);
      unmatchedTokens.push(tok);
    }
  }

  const correctedQuery = correctedTokens.join(" ");
  const wasCorrected = correctedQuery !== qLower;

  // Compute overall confidence
  const contentConfidences = tokenConfidences.filter((_, idx) => !STOP_WORDS.has(mergedTokens[idx] ?? ""));
  const scoresToAvg = contentConfidences.length > 0 ? contentConfidences : tokenConfidences;
  const avgConfidence =
    scoresToAvg.length > 0
      ? scoresToAvg.reduce((sum, s) => sum + s, 0) / scoresToAvg.length
      : 0;

  // Penalize if any content token was completely unmatched
  const unmatchedPenalty = unmatchedTokens.length > 0 ? 0.35 * (unmatchedTokens.length / Math.max(1, mergedTokens.length)) : 0;
  const confidence = Math.max(0, Math.min(1, avgConfidence - unmatchedPenalty));

  let confidenceLevel: TypoCorrectionResult["confidenceLevel"];
  if (!wasCorrected && unmatchedTokens.length === 0) {
    confidenceLevel = "exact";
  } else if (confidence >= SEARCH_CONFIG.confidenceThresholds.high) {
    confidenceLevel = "high";
  } else if (confidence >= SEARCH_CONFIG.confidenceThresholds.low) {
    confidenceLevel = "medium";
  } else {
    confidenceLevel = "low";
  }

  return {
    originalQuery: cleaned,
    correctedQuery,
    wasCorrected,
    confidence,
    confidenceLevel,
    unmatchedTokens,
  };
}

export function findLongestMatchingPrefix(
  rawQuery: string,
  vocab: SearchVocabulary,
  minLength = SEARCH_CONFIG.step3MinPrefixLength
): string | null {
  const cleaned = sanitizeSearchQuery(rawQuery).toLowerCase();
  if (cleaned.length < minLength) return null;

  // Check first token (or whole single-word query)
  const firstToken = cleaned.split(/\s+/)[0] ?? "";
  if (firstToken.length < minLength) return null;

  for (let len = firstToken.length; len >= minLength; len--) {
    const prefix = firstToken.slice(0, len);
    if (!/^[a-z0-9-]+$/i.test(prefix)) continue;
    for (const entry of vocab.entriesList) {
      if (entry.itemCount > 0 && entry.term.startsWith(prefix)) {
        return prefix;
      }
    }
  }

  return null;
}

export function matchesTypoTolerantText(
  haystack: string,
  rawQuery: string,
  vocab?: SearchVocabulary
): boolean {
  const cleaned = sanitizeSearchQuery(rawQuery).toLowerCase();
  if (!cleaned) return true;
  const hayLower = haystack.toLowerCase();
  if (hayLower.includes(cleaned)) return true;
  if (cleaned.length < SEARCH_CONFIG.minFuzzyLength || !vocab) return false;

  const correction = correctSearchQuery(cleaned, vocab);
  const target = correction.correctedQuery || cleaned;
  const tokens = target.split(/\s+/).filter(Boolean);
  if (tokens.length > 0 && tokens.every((t) => hayLower.includes(t))) {
    return true;
  }

  const prefix = findLongestMatchingPrefix(cleaned, vocab, SEARCH_CONFIG.step3MinPrefixLength);
  if (prefix && hayLower.includes(prefix)) {
    return true;
  }

  return false;
}
