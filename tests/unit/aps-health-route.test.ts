import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const mockGetCurrentUserAndProfile = vi.fn();

vi.mock("server-only", () => ({}));

vi.mock("@/lib/security/auth", () => ({
  getCurrentUserAndProfile: (...args: unknown[]) => mockGetCurrentUserAndProfile(...args),
}));

const APS_ENV_KEYS = [
  "FEATURE_AUTOCAD_ENABLED",
  "APS_CLIENT_ID",
  "APS_CLIENT_SECRET",
  "APS_AUTH_URL",
  "APS_SCOPES",
  "APS_BUCKET_KEY",
  "APS_REGION",
  "APS_DA_BASE_URL",
  "APS_DA_NICKNAME",
  "APS_DA_ENGINE",
  "APS_DA_APPBUNDLE_ID",
  "APS_DA_ACTIVITY_ID",
  "APS_DA_ALIAS",
] as const;

describe("GET /api/aps/health", () => {
  const originalEnv: Record<string, string | undefined> = {};

  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    for (const key of APS_ENV_KEYS) {
      originalEnv[key] = process.env[key];
      delete process.env[key];
    }
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of APS_ENV_KEYS) {
      if (originalEnv[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnv[key];
      }
    }
  });

  it("returns 403 when unauthenticated or not admin", async () => {
    const { GET } = await import("@/app/api/aps/health/route");

    mockGetCurrentUserAndProfile.mockResolvedValueOnce({ user: null, profile: null });
    const resUnauth = await GET(new Request("http://localhost/api/aps/health"));
    expect(resUnauth.status).toBe(403);
    expect(await resUnauth.json()).toEqual({ error: "forbidden" });

    mockGetCurrentUserAndProfile.mockResolvedValueOnce({
      user: { id: "u1", email: "user@example.com" },
      profile: { id: "u1", role: "customer" },
    });
    const resCustomer = await GET(new Request("http://localhost/api/aps/health"));
    expect(resCustomer.status).toBe(403);
    expect(await resCustomer.json()).toEqual({ error: "forbidden" });
  });

  it("returns { enabled: false } when flag is off for admin", async () => {
    mockGetCurrentUserAndProfile.mockResolvedValue({
      user: { id: "admin-1", email: "admin@example.com" },
      profile: { id: "admin-1", role: "admin" },
    });

    const { GET } = await import("@/app/api/aps/health/route");
    const res = await GET(new Request("http://localhost/api/aps/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ enabled: false });
  });

  it("lists missing variable NAMES and tokenOk: false when flag is on and vars are missing", async () => {
    process.env.FEATURE_AUTOCAD_ENABLED = "true";
    mockGetCurrentUserAndProfile.mockResolvedValue({
      user: { id: "admin-1", email: "admin@example.com" },
      profile: { id: "admin-1", role: "admin" },
    });

    const { GET } = await import("@/app/api/aps/health/route");
    const res = await GET(new Request("http://localhost/api/aps/health"));
    expect(res.status).toBe(200);

    const body = await res.json();
    expect(body.enabled).toBe(true);
    expect(body.tokenOk).toBe(false);
    expect(body.tokenError).toContain("Missing env vars:");
    expect(body.missing).toEqual({
      auth: ["APS_CLIENT_ID", "APS_CLIENT_SECRET", "APS_AUTH_URL", "APS_SCOPES"],
      storage: ["APS_BUCKET_KEY", "APS_REGION"],
      designAutomation: [
        "APS_DA_BASE_URL",
        "APS_DA_NICKNAME",
        "APS_DA_ENGINE",
        "APS_DA_APPBUNDLE_ID",
        "APS_DA_ACTIVITY_ID",
        "APS_DA_ALIAS",
      ],
    });
  });

  it("never leaks env values or tokens in the response body", async () => {
    const secretValues = {
      FEATURE_AUTOCAD_ENABLED: "true",
      APS_CLIENT_ID: "synthetic-client-id-value-991",
      APS_CLIENT_SECRET: "synthetic-client-secret-value-882",
      APS_AUTH_URL: "https://aps.example.invalid/auth/v2/token",
      APS_SCOPES: "data:read bucket:read",
      APS_BUCKET_KEY: "synthetic-bucket-key-773",
      APS_REGION: "US-SYNTH",
      APS_DA_BASE_URL: "https://aps.example.invalid/da/v3",
      APS_DA_NICKNAME: "synthetic-nick-664",
      APS_DA_ENGINE: "Autodesk.AutoCAD+24_3",
      APS_DA_APPBUNDLE_ID: "synthetic-bundle-555",
      APS_DA_ACTIVITY_ID: "synthetic-activity-446",
      APS_DA_ALIAS: "synthetic-alias-337",
    };
    Object.assign(process.env, secretValues);

    const fakeAccessToken = "eyJ.synthetic-secret-token-000.sig";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(JSON.stringify({ access_token: fakeAccessToken, expires_in: 3600 }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        })
      )
    );

    mockGetCurrentUserAndProfile.mockResolvedValue({
      user: { id: "admin-1", email: "admin@example.com" },
      profile: { id: "admin-1", role: "admin" },
    });

    const { GET } = await import("@/app/api/aps/health/route");
    const res = await GET(new Request("http://localhost/api/aps/health"));
    expect(res.status).toBe(200);

    const rawText = await res.text();
    const parsed = JSON.parse(rawText);
    expect(parsed).toEqual({
      enabled: true,
      missing: { auth: [], storage: [], designAutomation: [] },
      tokenOk: true,
      tokenError: null,
    });

    for (const [k, val] of Object.entries(secretValues)) {
      if (k === "FEATURE_AUTOCAD_ENABLED") continue;
      expect(rawText).not.toContain(val);
    }
    expect(rawText).not.toContain(fakeAccessToken);
  });

  it("defaults FEATURES.autocad to false", async () => {
    const { FEATURES } = await import("@/lib/flags");
    expect(FEATURES.autocad).toBe(false);
  });
});
