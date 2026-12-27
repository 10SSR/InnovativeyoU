interface BreakerState {
  failures: number;
  openUntilMs: number;
}

const breakers = new Map<string, BreakerState>();

export function isCircuitOpen(key: string, nowMs = Date.now()): boolean {
  const state = breakers.get(key);
  if (!state) return false;
  if (state.openUntilMs > nowMs) return true;
  if (state.openUntilMs !== 0 && state.openUntilMs <= nowMs) {
    // Half-open reset
    breakers.set(key, { failures: 0, openUntilMs: 0 });
  }
  return false;
}

export function recordCircuitSuccess(key: string): void {
  breakers.delete(key);
}

export function recordCircuitFailure(
  key: string,
  threshold: number,
  resetMs: number,
  nowMs = Date.now()
): void {
  const prev = breakers.get(key) ?? { failures: 0, openUntilMs: 0 };
  const failures = prev.failures + 1;
  const openUntilMs = failures >= threshold ? nowMs + resetMs : 0;
  breakers.set(key, { failures, openUntilMs });
}

export function resetAllCircuitBreakers(): void {
  breakers.clear();
}

export function getCircuitState(key: string): BreakerState {
  return breakers.get(key) ?? { failures: 0, openUntilMs: 0 };
}

function isRetryableStatus(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return /\b(429|500|502|503|504|rate.?limit|overloaded|timeout|malformed\s+json|invalid\s+json|unexpected\s+token)\b/i.test(
    err.message
  );
}

export async function withTimeoutAndRetry<T>(
  fn: () => Promise<T>,
  opts: { timeoutMs: number; retries?: number; backoffMs?: number; maxJitterMs?: number }
): Promise<T> {
  const retries = opts.retries ?? 3;
  const backoffMs = opts.backoffMs ?? 350;
  const maxJitterMs = opts.maxJitterMs ?? 150;
  let lastError: unknown;

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await new Promise<T>((resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Timeout after ${opts.timeoutMs}ms`)),
          opts.timeoutMs
        );
        fn()
          .then((val) => {
            clearTimeout(timer);
            resolve(val);
          })
          .catch((err) => {
            clearTimeout(timer);
            reject(err);
          });
      });
    } catch (err) {
      lastError = err;
      if (attempt < retries && isRetryableStatus(err)) {
        const expDelay = backoffMs * Math.pow(2, attempt);
        const jitter = maxJitterMs > 0 ? Math.floor(Math.random() * maxJitterMs) : 0;
        await new Promise((r) => setTimeout(r, expDelay + jitter));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}
