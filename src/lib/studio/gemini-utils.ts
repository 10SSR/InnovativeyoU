import "server-only";

export class StudioBusyError extends Error {
  readonly code = "STUDIO_BUSY";
  readonly status = 429;
  constructor(message = "Studio is busy right now. Please try again in a moment.") {
    super(message);
    this.name = "StudioBusyError";
  }
}

export class StudioUnavailableError extends Error {
  readonly code = "STUDIO_UNAVAILABLE";
  readonly status = 503;
  constructor(message = "Studio AI service is temporarily unavailable.") {
    super(message);
    this.name = "StudioUnavailableError";
  }
}

export interface TokenUsage {
  promptTokens: number | null;
  outputTokens: number | null;
  totalTokens: number | null;
}

export function extractTokenUsage(response: unknown): TokenUsage {
  const meta =
    response && typeof response === "object" && "usageMetadata" in response
      ? (response as { usageMetadata?: Record<string, unknown> }).usageMetadata
      : undefined;

  if (!meta) {
    return { promptTokens: null, outputTokens: null, totalTokens: null };
  }

  const prompt = typeof meta.promptTokenCount === "number" ? meta.promptTokenCount : null;
  const output = typeof meta.candidatesTokenCount === "number" ? meta.candidatesTokenCount : null;
  const total =
    typeof meta.totalTokenCount === "number"
      ? meta.totalTokenCount
      : prompt !== null && output !== null
        ? prompt + output
        : null;

  return { promptTokens: prompt, outputTokens: output, totalTokens: total };
}

function isRateLimitError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const msg = "message" in err && typeof err.message === "string" ? err.message : "";
  const status = "status" in err && typeof err.status === "number" ? err.status : 0;
  return status === 429 || /\b429\b|quota|rate.?limit|RESOURCE_EXHAUSTED/i.test(msg);
}

export async function withGeminiRetry<T>(
  fn: () => Promise<T>,
  opts: { maxAttempts?: number; baseDelayMs?: number; onRetry?: (attempt: number, err: unknown) => void } = {}
): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 3;
  const baseDelayMs = opts.baseDelayMs ?? 600;
  let lastErr: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (isRateLimitError(err)) {
        if (attempt < maxAttempts) {
          opts.onRetry?.(attempt, err);
          const delay = baseDelayMs * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 150);
          await new Promise((resolve) => setTimeout(resolve, delay));
          continue;
        }
        throw new StudioBusyError();
      }
      throw err;
    }
  }

  throw lastErr;
}

export interface JsonExtractResult {
  parsed: unknown;
  repaired: boolean;
  repairNotes: string[];
}

/**
 * Deterministically attempts to repair truncated JSON returned by an LLM
 * (e.g. cut off mid-array or mid-object due to maxOutputTokens):
 * - closes open string literals
 * - strips trailing incomplete key/value fragments or trailing commas
 * - closes open arrays/objects in LIFO order
 */
export function repairTruncatedJson(input: string): { text: string; repaired: boolean; notes: string[] } {
  const notes: string[] = [];
  let s = input.trim();
  const fencedMatch = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fencedMatch) {
    s = fencedMatch[1]!.trim();
    notes.push("stripped markdown code fence");
  } else if (s.startsWith("```")) {
    s = s.replace(/^```(?:json)?\s*/i, "").trim();
    notes.push("stripped unclosed markdown code fence");
  }

  const startIdx = s.indexOf("{");
  if (startIdx === -1) {
    return { text: s, repaired: false, notes };
  }
  s = s.slice(startIdx);

  // Fast path: already valid JSON
  try {
    JSON.parse(s);
    return { text: s, repaired: false, notes };
  } catch {
    // proceed to deterministic repair
  }

  const tryParse = (candidate: string): boolean => {
    try {
      JSON.parse(candidate);
      return true;
    } catch {
      return false;
    }
  };

  // Helper: balance open strings, brackets, braces on a slice
  const closeOpenStructures = (raw: string): string => {
    let out = raw.replace(/,\s*$/, "");
    let inString = false;
    let escaped = false;
    const stack: string[] = [];

    for (let i = 0; i < out.length; i++) {
      const ch = out[i]!;
      if (escaped) {
        escaped = false;
        continue;
      }
      if (inString) {
        if (ch === "\\") escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === "{") {
        stack.push("}");
      } else if (ch === "[") {
        stack.push("]");
      } else if (ch === "}" || ch === "]") {
        if (stack.length > 0 && stack[stack.length - 1] === ch) {
          stack.pop();
        }
      }
    }

    if (inString) {
      if (out.endsWith("\\")) out = out.slice(0, -1);
      out += '"';
    }
    // Remove dangling key like `,"foo":` or `,"foo"` right before closing
    out = out
      .replace(/,\s*"[^"]*"\s*:\s*$/, "")
      .replace(/,\s*"[^"]*"\s*$/, "")
      .replace(/,\s*$/, "");

    while (stack.length > 0) {
      out += stack.pop();
    }
    return out;
  };

  // Attempt 1: direct structural close
  const direct = closeOpenStructures(s);
  if (tryParse(direct)) {
    notes.push("closed truncated JSON structures");
    return { text: direct, repaired: true, notes };
  }

  // Attempt 2: progressively drop the last incomplete item/object separated by `},` or `,`
  let trimmed = s;
  for (let pass = 0; pass < 8; pass++) {
    const lastObjComma = trimmed.lastIndexOf("},");
    const lastArrComma = trimmed.lastIndexOf("],");
    const lastComma = trimmed.lastIndexOf(",");
    const cut = Math.max(lastObjComma, lastArrComma, lastComma);
    if (cut <= 0) break;
    trimmed =
      cut === lastObjComma || cut === lastArrComma
        ? trimmed.slice(0, cut + 1)
        : trimmed.slice(0, cut);
    const candidate = closeOpenStructures(trimmed);
    if (tryParse(candidate)) {
      notes.push(`dropped incomplete trailing element (${pass + 1} pass${pass === 0 ? "" : "es"}) and closed JSON`);
      return { text: candidate, repaired: true, notes };
    }
  }

  return { text: direct, repaired: false, notes };
}

export function extractJsonObjectWithRepair(text: string): JsonExtractResult {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fencedMatch ? fencedMatch[1]! : trimmed).trim();
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");

  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      return { parsed, repaired: false, repairNotes: [] };
    } catch {
      // fall through to deterministic truncation repair
    }
  }

  const repaired = repairTruncatedJson(candidate);
  if (repaired.repaired) {
    return {
      parsed: JSON.parse(repaired.text),
      repaired: true,
      repairNotes: repaired.notes,
    };
  }

  throw new Error("Model did not return a valid JSON object.");
}

export function extractJsonObject(text: string): unknown {
  return extractJsonObjectWithRepair(text).parsed;
}
