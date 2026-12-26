import crypto from "node:crypto";
import type { ReviewerReport, StructuredDraft } from "./types";

interface CacheEntry {
  report: ReviewerReport;
  expiresAtMs: number;
}

const memoryCache = new Map<string, CacheEntry>();

export function hashStructuredDraft(draft: StructuredDraft): string {
  const stable = JSON.stringify({
    parts: draft.parts,
    wiring: draft.wiring,
    power: draft.power,
    code: draft.code,
    hazards: draft.hazards,
    steps: draft.steps,
    answerMarkdown: draft.answerMarkdown,
  });
  return crypto.createHash("sha256").update(stable).digest("hex").slice(0, 32);
}

export function getCachedReviewerReport(
  draftHash: string,
  reviewer: "safety" | "code",
  nowMs = Date.now()
): ReviewerReport | null {
  const key = `${reviewer}:${draftHash}`;
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.expiresAtMs <= nowMs) {
    memoryCache.delete(key);
    return null;
  }
  return { ...entry.report, cached: true };
}

export function setCachedReviewerReport(
  draftHash: string,
  reviewer: "safety" | "code",
  report: ReviewerReport,
  ttlMs: number,
  maxEntries: number,
  nowMs = Date.now()
): void {
  if (report.verdict === "unavailable") return;
  const key = `${reviewer}:${draftHash}`;
  if (memoryCache.size >= maxEntries) {
    const oldestKey = memoryCache.keys().next().value;
    if (oldestKey) memoryCache.delete(oldestKey);
  }
  memoryCache.set(key, {
    report: { ...report, cached: false },
    expiresAtMs: nowMs + ttlMs,
  });
}

export function clearReviewerCache(): void {
  memoryCache.clear();
}
