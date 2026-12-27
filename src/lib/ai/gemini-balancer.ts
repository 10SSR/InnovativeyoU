import "server-only";
import { GoogleGenAI } from "@google/genai";

export class GeminiKeyUnavailableError extends Error {
  readonly code = "GEMINI_KEY_UNAVAILABLE";
  readonly status = 503;
  constructor(message = "GEMINI_API_KEY is not configured on the server.") {
    super(message);
    this.name = "GeminiKeyUnavailableError";
  }
}

export interface GeminiPoolStatus {
  totalKeys: number;
  healthyKeys: number;
  cooldownKeys: number;
}

const DEFAULT_RATE_LIMIT_COOLDOWN_MS = 60_000;
const DEFAULT_INVALID_KEY_COOLDOWN_MS = 10 * 60_000;
const DEFAULT_TRANSIENT_COOLDOWN_MS = 10_000;
const MIN_COOLDOWN_MS = 5_000;
const MAX_COOLDOWN_MS = 5 * 60_000;

interface KeyState {
  cooldownUntil: number;
  lastErrorKind: "rate_limit" | "auth" | "transient" | null;
}

let roundRobinCursor = 0;
const keyStates = new Map<string, KeyState>();
const clientCache = new Map<string, GoogleGenAI>();

function splitKeyList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(/[\s,;]+/)
    .map((k) => k.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

/**
 * Collects unique Gemini API keys from common Vercel/local env conventions:
 *  - GEMINI_API_KEYS (comma/newline/semicolon separated)
 *  - GEMINI_API_KEY  (single key or separated list)
 *  - GEMINI_API_KEY_1, GEMINI_API_KEY_2, ... or GEMINI_API_KEY2, GEMINI_API_KEY3, ... (sorted numerically)
 */
export function getGeminiApiKeys(
  env: Record<string, string | undefined> = process.env
): string[] {
  const seen = new Set<string>();
  const keys: string[] = [];

  const add = (candidate: string) => {
    const cleaned = candidate.trim();
    if (!cleaned || seen.has(cleaned)) return;
    seen.add(cleaned);
    keys.push(cleaned);
  };

  for (const k of splitKeyList(env.GEMINI_API_KEYS)) add(k);
  for (const k of splitKeyList(env.GEMINI_API_KEY)) add(k);

  const numbered = Object.keys(env)
    .map((name) => {
      const m = /^GEMINI_API_KEY_?(\d+)$/.exec(name);
      return m ? { name, index: Number(m[1]) } : null;
    })
    .filter((entry): entry is { name: string; index: number } => entry !== null)
    .sort((a, b) => a.index - b.index);

  for (const { name } of numbered) {
    for (const k of splitKeyList(env[name])) add(k);
  }

  return keys;
}

export function hasGeminiApiKey(
  env: Record<string, string | undefined> = process.env
): boolean {
  return getGeminiApiKeys(env).length > 0;
}

export function getGeminiPoolStatus(
  now = Date.now(),
  env: Record<string, string | undefined> = process.env
): GeminiPoolStatus {
  const keys = getGeminiApiKeys(env);
  let cooldownKeys = 0;
  for (const key of keys) {
    const state = keyStates.get(key);
    if (state && state.cooldownUntil > now) cooldownKeys++;
  }
  return {
    totalKeys: keys.length,
    healthyKeys: keys.length - cooldownKeys,
    cooldownKeys,
  };
}

function getOrCreateClient(apiKey: string): GoogleGenAI {
  let client = clientCache.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({ apiKey });
    clientCache.set(apiKey, client);
  }
  return client;
}

function extractStatusCode(err: unknown): number {
  if (!err || typeof err !== "object") return 0;
  if ("status" in err && typeof err.status === "number") return err.status;
  if ("code" in err && typeof err.code === "number") return err.code;
  return 0;
}

function extractMessage(err: unknown): string {
  if (!err || typeof err !== "object") return String(err ?? "");
  if ("message" in err && typeof err.message === "string") return err.message;
  return String(err);
}

function parseRetryAfterMs(err: unknown): number | null {
  const msg = extractMessage(err);
  const match = /retry\s*(?:in|after)\s*([\d.]+)\s*s/i.exec(msg);
  if (!match) return null;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.min(MAX_COOLDOWN_MS, Math.max(MIN_COOLDOWN_MS, Math.round(seconds * 1000)));
}

export type GeminiErrorKind = "rate_limit" | "auth" | "transient" | "fatal";

export function classifyGeminiError(err: unknown): GeminiErrorKind {
  const status = extractStatusCode(err);
  const msg = extractMessage(err);

  if (
    status === 429 ||
    /\b429\b|quota|rate.?limit|RESOURCE_EXHAUSTED|too many requests/i.test(msg)
  ) {
    return "rate_limit";
  }

  if (
    status === 401 ||
    status === 403 ||
    /\b401\b|\b403\b|API_KEY_INVALID|API key not valid|PERMISSION_DENIED|UNAUTHENTICATED|invalid api key|revoked/i.test(
      msg
    )
  ) {
    return "auth";
  }

  if (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    /\b(500|502|503|504)\b|UNAVAILABLE|INTERNAL|DEADLINE_EXCEEDED|overloaded|fetch failed|ECONNRESET|ETIMEDOUT/i.test(
      msg
    )
  ) {
    return "transient";
  }

  return "fatal";
}

function markKeyFailure(apiKey: string, kind: Exclude<GeminiErrorKind, "fatal">, err: unknown) {
  const now = Date.now();
  let cooldownMs = DEFAULT_TRANSIENT_COOLDOWN_MS;
  if (kind === "rate_limit") {
    cooldownMs = parseRetryAfterMs(err) ?? DEFAULT_RATE_LIMIT_COOLDOWN_MS;
  } else if (kind === "auth") {
    cooldownMs = DEFAULT_INVALID_KEY_COOLDOWN_MS;
  }
  keyStates.set(apiKey, {
    cooldownUntil: now + cooldownMs,
    lastErrorKind: kind,
  });
}

function markKeySuccess(apiKey: string) {
  const existing = keyStates.get(apiKey);
  if (existing && existing.cooldownUntil > 0) {
    keyStates.delete(apiKey);
  }
}

/**
 * Returns the ordered list of keys to attempt for the next request:
 *  1. Healthy (non-cooldown) keys starting from the round-robin cursor.
 *  2. Cooldown keys sorted by earliest cooldown expiration (automatic recovery fallback).
 */
function pickAttemptOrder(keys: string[], now: number): string[] {
  const count = keys.length;
  const start = roundRobinCursor % count;
  roundRobinCursor = (roundRobinCursor + 1) % count;

  const healthy: string[] = [];
  const cooling: Array<{ key: string; until: number }> = [];

  for (let i = 0; i < count; i++) {
    const key = keys[(start + i) % count]!;
    const state = keyStates.get(key);
    if (state && state.cooldownUntil > now) {
      cooling.push({ key, until: state.cooldownUntil });
    } else {
      healthy.push(key);
    }
  }

  cooling.sort((a, b) => a.until - b.until);
  return [...healthy, ...cooling.map((c) => c.key)];
}

/**
 * Executes a Gemini operation using round-robin load balancing and automatic
 * failover across all configured API keys.
 */
export async function withGeminiKey<T>(
  fn: (ai: GoogleGenAI, apiKey: string) => Promise<T>,
  opts: {
    env?: Record<string, string | undefined>;
    now?: () => number;
    maxAttempts?: number;
  } = {}
): Promise<T> {
  const keys = getGeminiApiKeys(opts.env);
  if (keys.length === 0) {
    throw new GeminiKeyUnavailableError();
  }

  const now = (opts.now ?? Date.now)();
  const orderedKeys = pickAttemptOrder(keys, now);
  const attempts = Math.min(orderedKeys.length, opts.maxAttempts ?? orderedKeys.length);

  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    const apiKey = orderedKeys[i]!;
    const ai = getOrCreateClient(apiKey);
    try {
      const result = await fn(ai, apiKey);
      markKeySuccess(apiKey);
      return result;
    } catch (err) {
      lastErr = err;
      const kind = classifyGeminiError(err);
      if (kind === "fatal") {
        throw err;
      }
      markKeyFailure(apiKey, kind, err);
    }
  }

  throw lastErr;
}

/**
 * Selects a single balanced GoogleGenAI client for the current request
 * (useful when a helper expects a client instance directly).
 */
export function getBalancedGenAI(
  env: Record<string, string | undefined> = process.env
): { ai: GoogleGenAI; apiKey: string } {
  const keys = getGeminiApiKeys(env);
  if (keys.length === 0) {
    throw new GeminiKeyUnavailableError();
  }
  const ordered = pickAttemptOrder(keys, Date.now());
  const apiKey = ordered[0]!;
  return { ai: getOrCreateClient(apiKey), apiKey };
}

/**
 * Resets internal round-robin cursor, cooldown states, and cached clients.
 * Intended for unit tests.
 */
export function resetGeminiBalancerState() {
  roundRobinCursor = 0;
  keyStates.clear();
  clientCache.clear();
}
