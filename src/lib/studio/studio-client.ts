export type StudioErrorKind =
  | "auth_expired"
  | "rate_limited"
  | "server_error"
  | "timeout"
  | "network_offline"
  | "client_error";

export interface StudioClientError {
  kind: StudioErrorKind;
  message: string;
  referenceId: string;
  status?: number;
  retryAfterSeconds?: number;
}

export interface StudioFetchResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T | null;
  error: StudioClientError | null;
  retriesUsed: number;
}

export interface StudioFetchOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  getIdToken?: (forceRefresh?: boolean) => Promise<string | null>;
  timeoutMs?: number;
  maxRetries?: number;
  onStatus?: (message: string) => void;
  /** Optional health check override for deterministic tests. */
  checkHealth?: () => Promise<boolean>;
}

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

function makeClientRef(): string {
  return `REF-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
}

async function defaultCheckHealth(): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return false;
  }
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch("/api/studio/health", {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(t);
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isAbortError(err: unknown): boolean {
  return (
    (err instanceof DOMException && err.name === "AbortError") ||
    (err instanceof Error && err.name === "AbortError")
  );
}

/**
 * Resilient Studio API client:
 * - Attaches fresh Firebase ID token when signed in.
 * - On 401, refreshes ID token once and retries once before returning `auth_expired`.
 * - Silently auto-retries network errors, timeouts, 429, 502, 503, 504 (up to maxRetries with backoff).
 * - Only reports "Check your connection" when fetch threw a network error AND
 *   `navigator.onLine === false` or `/api/studio/health` also fails.
 * - Non-JSON 5xx responses report "Something went wrong on our side" with a reference ID.
 */
export async function studioFetch<T = Record<string, unknown>>(
  url: string,
  options: StudioFetchOptions = {}
): Promise<StudioFetchResult<T>> {
  const method = options.method ?? "POST";
  const timeoutMs = options.timeoutMs ?? 30_000;
  const maxRetries = options.maxRetries ?? 2; // up to 3 total attempts
  const checkHealth = options.checkHealth ?? defaultCheckHealth;

  let refreshedTokenOnce = false;
  let retriesUsed = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {};
      if (options.body !== undefined) {
        headers["Content-Type"] = "application/json";
      }
      if (options.getIdToken) {
        try {
          const token = await options.getIdToken(false);
          if (token) headers.Authorization = `Bearer ${token}`;
        } catch {
          // Proceed without bearer header if token fetch throws; server handles guest/401
        }
      }

      const res = await fetch(url, {
        method,
        headers,
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Parse JSON safely — never throw SyntaxError on HTML 500 pages!
      const rawText = await res.text();
      let parsed: Record<string, unknown> | null = null;
      let isJson = false;
      if (rawText.trim()) {
        try {
          parsed = JSON.parse(rawText) as Record<string, unknown>;
          isJson = true;
        } catch {
          isJson = false;
        }
      }

      if (res.ok && isJson) {
        return {
          ok: true,
          status: res.status,
          data: parsed as T,
          error: null,
          retriesUsed,
        };
      }

      const serverRef =
        parsed && typeof parsed.referenceId === "string"
          ? parsed.referenceId
          : makeClientRef();

      // 401: refresh token once and retry
      if (res.status === 401) {
        if (options.getIdToken && !refreshedTokenOnce) {
          refreshedTokenOnce = true;
          options.onStatus?.("Refreshing your session…");
          const fresh = await options.getIdToken(true).catch(() => null);
          if (fresh) {
            retriesUsed += 1;
            const retryRes = await fetch(url, {
              method,
              headers: {
                ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
                Authorization: `Bearer ${fresh}`,
              },
              body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
            });
            const retryText = await retryRes.text();
            let retryJson: Record<string, unknown> | null = null;
            try {
              retryJson = retryText.trim() ? (JSON.parse(retryText) as Record<string, unknown>) : null;
            } catch {
              retryJson = null;
            }
            if (retryRes.ok && retryJson) {
              return {
                ok: true,
                status: retryRes.status,
                data: retryJson as T,
                error: null,
                retriesUsed,
              };
            }
          }
        }
        return {
          ok: false,
          status: 401,
          data: parsed as T | null,
          error: {
            kind: "auth_expired",
            message:
              (parsed && typeof parsed.error === "string" && parsed.error) ||
              "Your session expired. Please sign in again to continue.",
            referenceId: serverRef,
            status: 401,
          },
          retriesUsed,
        };
      }

      // Retryable 429 / 502 / 503 / 504
      if (RETRYABLE_STATUSES.has(res.status) && attempt < maxRetries) {
        retriesUsed += 1;
        options.onStatus?.(
          res.status === 429
            ? "Studio is busy — retrying automatically…"
            : "Finishing your request — retrying automatically…"
        );
        const retryAfterHeader = res.headers.get("retry-after");
        const delayMs =
          retryAfterHeader && Number.isFinite(Number(retryAfterHeader))
            ? Math.min(5000, Math.max(500, Number(retryAfterHeader) * 1000))
            : 450 * Math.pow(2, attempt);
        await sleep(delayMs);
        continue;
      }

      if (res.status === 403 || res.status === 429) {
        const retryAfterHeader = res.headers.get("retry-after");
        const retryAfterSeconds =
          retryAfterHeader && Number.isFinite(Number(retryAfterHeader))
            ? Number(retryAfterHeader)
            : undefined;
        return {
          ok: false,
          status: res.status,
          data: parsed as T | null,
          error: {
            kind: "rate_limited",
            message:
              (parsed && typeof parsed.error === "string" && parsed.error) ||
              (res.status === 429
                ? "Studio is busy or you've reached the temporary limit. Please wait a moment and retry."
                : "You don't have permission for this action."),
            referenceId: serverRef,
            status: res.status,
            retryAfterSeconds,
          },
          retriesUsed,
        };
      }

      if (res.status >= 500 || !isJson) {
        return {
          ok: false,
          status: res.status,
          data: null,
          error: {
            kind: "server_error",
            message: "Something went wrong on our side.",
            referenceId: serverRef,
            status: res.status,
          },
          retriesUsed,
        };
      }

      return {
        ok: false,
        status: res.status,
        data: parsed as T | null,
        error: {
          kind: "client_error",
          message:
            (parsed && typeof parsed.error === "string" && parsed.error) ||
            "Could not process that request.",
          referenceId: serverRef,
          status: res.status,
        },
        retriesUsed,
      };
    } catch (err) {
      clearTimeout(timeoutId);

      if (attempt < maxRetries) {
        retriesUsed += 1;
        options.onStatus?.(
          isAbortError(err)
            ? "Taking a little longer — retrying automatically…"
            : "Reconnecting to Concept Studio…"
        );
        await sleep(450 * Math.pow(2, attempt));
        continue;
      }

      if (isAbortError(err)) {
        return {
          ok: false,
          status: 0,
          data: null,
          error: {
            kind: "timeout",
            message: "The request timed out before finishing. Your idea is saved — please retry.",
            referenceId: makeClientRef(),
          },
          retriesUsed,
        };
      }

      // Network error: confirm with navigator.onLine and /api/studio/health before blaming user's connection
      const isHealthy = await checkHealth();
      if (!isHealthy) {
        return {
          ok: false,
          status: 0,
          data: null,
          error: {
            kind: "network_offline",
            message: "Could not reach the Studio service. Check your connection and retry.",
            referenceId: makeClientRef(),
          },
          retriesUsed,
        };
      }

      return {
        ok: false,
        status: 0,
        data: null,
        error: {
          kind: "server_error",
          message: "Something went wrong on our side.",
          referenceId: makeClientRef(),
        },
        retriesUsed,
      };
    }
  }

  return {
    ok: false,
    status: 0,
    data: null,
    error: {
      kind: "server_error",
      message: "Something went wrong on our side.",
      referenceId: makeClientRef(),
    },
    retriesUsed,
  };
}
