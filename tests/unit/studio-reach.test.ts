import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));

import { studioFetch } from "@/lib/studio/studio-client";
import { runPlannerAI } from "@/lib/studio/planner";
import {
  findPlannerTraceByRef,
  recordStudioErrorTrace,
} from "@/lib/studio/planner-traces";
import { getLibraryKeySet } from "@/lib/studio/parts";
import { validateDesignSpec } from "@/lib/studio/spec-schema";
import { GET as healthGet } from "@/app/api/studio/health/route";

const ONE_WORD_IDEAS = [
  "DRONE",
  "RC car",
  "robot arm",
  "F1 car",
  "hexapod",
  "plant waterer",
];

describe("Concept Studio Reachability, Honest Errors & Auth", () => {
  const knownKeys = getLibraryKeySet();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("one-word and short ideas all return valid specs even with AI offline", async () => {
    const results: Array<{ idea: string; archetype: string; step: string; parts: number }> = [];
    for (const idea of ONE_WORD_IDEAS) {
      const res = await runPlannerAI({
        idea,
        uid: "u-one",
        _generateOverride: async () => {
          throw new Error("offline");
        },
        _logUsageOverride: async () => {},
        _attachSkusOverride: async (spec) => ({ spec, catalogueByKey: {} }),
        _skipCapCheck: true,
      });
      expect(validateDesignSpec(res.spec, knownKeys).ok, idea).toBe(true);
      results.push({
        idea,
        archetype: res.archetypeId,
        step: res.ladderStep,
        parts: res.spec.parts.length,
      });
    }
    console.log("ONE_WORD_IDEAS_RESULTS:", JSON.stringify(results, null, 2));
  });

  it("401 expired token refreshes ID token once and succeeds", async () => {
    let calls = 0;
    const getIdToken = vi.fn(async (forceRefresh?: boolean) =>
      forceRefresh ? "fresh-token" : "stale-token"
    );
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
      calls++;
      const auth = (init?.headers as Record<string, string>)?.Authorization;
      if (auth === "Bearer stale-token") {
        return new Response(JSON.stringify({ error: "Expired" }), { status: 401 });
      }
      return new Response(JSON.stringify({ ok: true, id: "p123" }), { status: 200 });
    });

    const result = await studioFetch<{ ok: boolean; id: string }>("/api/studio/projects", {
      body: { idea: "DRONE" },
      getIdToken,
      maxRetries: 1,
    });
    expect(result.ok).toBe(true);
    expect(result.data?.id).toBe("p123");
    expect(calls).toBe(2);
    expect(getIdToken).toHaveBeenCalledWith(true);
  });

  it("401 persists after refresh returns auth_expired (not network_offline)", async () => {
    const getIdToken = vi.fn(async () => "bad-token");
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      new Response(JSON.stringify({ error: "Session expired" }), { status: 401 })
    );

    const result = await studioFetch("/api/studio/projects", {
      body: { idea: "DRONE" },
      getIdToken,
      maxRetries: 0,
    });
    expect(result.ok).toBe(false);
    expect(result.error?.kind).toBe("auth_expired");
    expect(result.error?.status).toBe(401);
  });

  it("HTTP 500 with HTML returns server_error with referenceId (never blames connection)", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html><body>Internal Server Error</body></html>", {
        status: 500,
        headers: { "Content-Type": "text/html" },
      })
    );

    const result = await studioFetch("/api/studio/plan", {
      body: { idea: "DRONE" },
      maxRetries: 0,
    });
    expect(result.ok).toBe(false);
    expect(result.error?.kind).toBe("server_error");
    expect(result.error?.message).toBe("Something went wrong on our side.");
    expect(result.error?.message).not.toMatch(/connection/i);
    expect(result.error?.referenceId).toMatch(/^REF-/);
  });

  it("HTTP 429 auto-retries silently and succeeds on second attempt", async () => {
    let calls = 0;
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => {
      calls++;
      if (calls === 1) {
        return new Response(JSON.stringify({ error: "Busy" }), {
          status: 429,
          headers: { "Retry-After": "0" },
        });
      }
      return new Response(JSON.stringify({ spec: { title: "Drone" } }), { status: 200 });
    });

    const result = await studioFetch("/api/studio/plan", {
      body: { idea: "DRONE" },
      maxRetries: 2,
    });
    expect(result.ok).toBe(true);
    expect(calls).toBe(2);
    expect(result.retriesUsed).toBe(1);
  });

  it("network error blames connection ONLY when health check also fails", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));

    const offlineRes = await studioFetch("/api/studio/plan", {
      body: { idea: "DRONE" },
      maxRetries: 0,
      checkHealth: async () => false,
    });
    expect(offlineRes.error?.kind).toBe("network_offline");
    expect(offlineRes.error?.message).toMatch(/Check your connection/i);

    const serverSideRes = await studioFetch("/api/studio/plan", {
      body: { idea: "DRONE" },
      maxRetries: 0,
      checkHealth: async () => true,
    });
    expect(serverSideRes.error?.kind).toBe("server_error");
    expect(serverSideRes.error?.message).toBe("Something went wrong on our side.");
  });

  it("timeout returns honest timeout message", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(
      () => new Promise((_resolve, reject) => setTimeout(() => reject(new DOMException("Aborted", "AbortError")), 15))
    );

    const result = await studioFetch("/api/studio/plan", {
      body: { idea: "DRONE" },
      timeoutMs: 100,
      maxRetries: 0,
    });
    expect(result.error?.kind).toBe("timeout");
    expect(result.error?.message).toMatch(/timed out/i);
  });

  it("stores and retrieves server error traces by referenceId", async () => {
    const refId = await recordStudioErrorTrace({
      uid: "u-trace",
      idea: "DRONE",
      stage: "planner",
      error: new Error("Simulated backend crash"),
      statusCode: 500,
    });
    const found = await findPlannerTraceByRef(refId);
    expect(found).not.toBeNull();
    expect(found?.referenceId).toBe(refId);
    expect(found?.attempts[0]?.errors[0]).toContain("Simulated backend crash");
  });

  it("GET /api/studio/health reports status without leaking secrets", async () => {
    const res = await healthGet();
    expect(res.status).toBe(200);
    const json = (await res.json()) as Record<string, unknown>;
    expect(json.ok).toBe(true);
    expect(json.service).toBe("concept-studio");
    expect(typeof json.firebaseConfigured).toBe("boolean");
    expect(typeof json.modelConfigured).toBe("boolean");
    const serialized = JSON.stringify(json);
    expect(serialized).not.toMatch(/PRIVATE_KEY|API_KEY|AIza/);
  });
});
