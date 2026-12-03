"use client";

const RECENT_KEY = "iyou-recent-searches";
const listeners = new Set<() => void>();
const EMPTY: string[] = [];
let cachedRaw: string | null = null;
let cachedParsed: string[] = EMPTY;

export function subscribeRecentSearches(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getRecentSearchesSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY;
  const raw = window.localStorage.getItem(RECENT_KEY);
  if (raw === cachedRaw) return cachedParsed;
  cachedRaw = raw;
  try {
    cachedParsed = raw ? (JSON.parse(raw) as string[]) : EMPTY;
  } catch {
    cachedParsed = EMPTY;
  }
  return cachedParsed;
}

export function getRecentSearchesServerSnapshot(): string[] {
  return EMPTY;
}

export function addRecentSearch(term: string): void {
  const trimmed = term.trim();
  if (!trimmed || typeof window === "undefined") return;
  try {
    const prev = JSON.parse(window.localStorage.getItem(RECENT_KEY) || "[]") as string[];
    const next = [
      trimmed,
      ...prev.filter((x) => x.toLowerCase() !== trimmed.toLowerCase()),
    ].slice(0, 6);
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    cachedRaw = null;
    listeners.forEach((l) => l());
  } catch {
    // ignore storage errors
  }
}

export function clearRecentSearches(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RECENT_KEY);
    cachedRaw = null;
    cachedParsed = EMPTY;
    listeners.forEach((l) => l());
  } catch {
    // ignore
  }
}
