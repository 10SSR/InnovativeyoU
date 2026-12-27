import { describe, it, expect, beforeEach, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  classifyGeminiError,
  getGeminiApiKeys,
  getGeminiPoolStatus,
  hasGeminiApiKey,
  resetGeminiBalancerState,
  withGeminiKey,
  GeminiKeyUnavailableError,
} from "@/lib/ai/gemini-balancer";

describe("Gemini API Key Load Balancer", () => {
  beforeEach(() => {
    resetGeminiBalancerState();
  });

  it("collects and deduplicates keys from GEMINI_API_KEYS, GEMINI_API_KEY, and numbered keys (with or without underscore)", () => {
    const keys = getGeminiApiKeys({
      GEMINI_API_KEYS: "key-a, key-b\nkey-a",
      GEMINI_API_KEY: "key-c",
      GEMINI_API_KEY_10: "key-10",
      GEMINI_API_KEY2: "key-2",
      GEMINI_API_KEY3: "key-3",
      GEMINI_API_KEY_1: "key-b",
    });
    expect(keys).toEqual(["key-a", "key-b", "key-c", "key-2", "key-3", "key-10"]);
    expect(hasGeminiApiKey({ GEMINI_API_KEY2: "key-2" })).toBe(true);
    expect(hasGeminiApiKey({})).toBe(false);
  });

  it("throws GeminiKeyUnavailableError when no keys are configured", async () => {
    await expect(withGeminiKey(async () => "ok", { env: {} })).rejects.toBeInstanceOf(
      GeminiKeyUnavailableError
    );
  });

  it("distributes requests in round-robin order across healthy keys", async () => {
    const env = { GEMINI_API_KEYS: "k1,k2,k3" };
    const used: string[] = [];

    for (let i = 0; i < 6; i++) {
      await withGeminiKey(
        async (_ai, key) => {
          used.push(key);
          return key;
        },
        { env }
      );
    }

    expect(used).toEqual(["k1", "k2", "k3", "k1", "k2", "k3"]);
  });

  it("fails over immediately on 429 rate limit and cools down the exhausted key", async () => {
    const env = { GEMINI_API_KEYS: "k1,k2" };
    const attempts: string[] = [];

    const result = await withGeminiKey(
      async (_ai, key) => {
        attempts.push(key);
        if (key === "k1") {
          const err = new Error("429 RESOURCE_EXHAUSTED quota exceeded");
          throw err;
        }
        return `ok:${key}`;
      },
      { env }
    );

    expect(result).toBe("ok:k2");
    expect(attempts).toEqual(["k1", "k2"]);

    const status = getGeminiPoolStatus(Date.now(), env);
    expect(status.totalKeys).toBe(2);
    expect(status.healthyKeys).toBe(1);
    expect(status.cooldownKeys).toBe(1);

    // Next call skips k1 while it is in cooldown
    const nextUsed = await withGeminiKey(async (_ai, key) => key, { env });
    expect(nextUsed).toBe("k2");
  });

  it("does not retry other keys on fatal 400 errors", async () => {
    const env = { GEMINI_API_KEYS: "k1,k2" };
    const attempts: string[] = [];

    await expect(
      withGeminiKey(
        async (_ai, key) => {
          attempts.push(key);
          const err = new Error("Invalid JSON schema in prompt");
          (err as Error & { status?: number }).status = 400;
          throw err;
        },
        { env }
      )
    ).rejects.toThrow(/Invalid JSON schema/);

    expect(attempts).toEqual(["k1"]);
  });

  it("classifies error kinds accurately", () => {
    expect(classifyGeminiError({ status: 429, message: "Too many requests" })).toBe("rate_limit");
    expect(classifyGeminiError(new Error("RESOURCE_EXHAUSTED"))).toBe("rate_limit");
    expect(classifyGeminiError({ status: 403, message: "API_KEY_INVALID" })).toBe("auth");
    expect(classifyGeminiError({ status: 503, message: "UNAVAILABLE" })).toBe("transient");
    expect(classifyGeminiError({ status: 400, message: "Bad request" })).toBe("fatal");
  });
});
