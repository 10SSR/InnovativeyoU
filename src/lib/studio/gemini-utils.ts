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

export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = (fencedMatch ? fencedMatch[1]! : trimmed).trim();
  const firstBrace = candidate.indexOf("{");
  const lastBrace = candidate.lastIndexOf("}");
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error("Model did not return a valid JSON object.");
  }
  return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
}
