import { describe, expect, it, vi, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));

const mockCookieSet = vi.fn();
const mockCookieDelete = vi.fn();
const mockCookieGet = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    set: mockCookieSet,
    delete: mockCookieDelete,
    get: mockCookieGet,
  })),
}));

const mockVerifyIdToken = vi.fn();
const mockVerifySessionCookie = vi.fn();
const mockCreateSessionCookie = vi.fn();
const mockSetCustomUserClaims = vi.fn();
const mockProfileGet = vi.fn();
const mockProfileSet = vi.fn();
const mockProfileUpdate = vi.fn();

vi.mock("@/lib/firebase/admin", () => ({
  isFirebaseAdminConfigured: () => true,
  getAdminAuth: () => ({
    verifyIdToken: mockVerifyIdToken,
    verifySessionCookie: mockVerifySessionCookie,
    createSessionCookie: mockCreateSessionCookie,
    setCustomUserClaims: mockSetCustomUserClaims,
  }),
  getAdminDb: () => ({
    collection: () => ({
      doc: () => ({
        get: mockProfileGet,
        set: mockProfileSet,
        update: mockProfileUpdate,
      }),
    }),
  }),
}));

vi.mock("@/lib/env", () => ({
  isAdminEmail: () => false,
}));

vi.mock("@/lib/ai/guest-identity", () => ({
  GUEST_COOKIE_NAME: "iyou_guest",
  getGuestIdFromCookies: async () => null,
}));

vi.mock("@/lib/ai/conversations", () => ({
  migrateGuestConversationsToUser: async () => {},
}));

import { POST as sessionPost } from "@/app/api/auth/session/route";
import { getCurrentUserAndProfile, requireAdminUser } from "@/lib/security/auth";

describe("Auth session resilience under Firestore quota exhaustion", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("POST /api/auth/session still sets __session cookie when Firestore profiles read throws RESOURCE_EXHAUSTED", async () => {
    mockVerifyIdToken.mockResolvedValue({ uid: "u1", email: "user@example.com", name: "User" });
    mockCreateSessionCookie.mockResolvedValue("signed-session-cookie");
    mockProfileGet.mockRejectedValue(new Error("8 RESOURCE_EXHAUSTED: Quota exceeded."));

    const req = new Request("http://localhost:3000/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: "valid-firebase-id-token-123456" }),
    });

    const res = await sessionPost(req);
    expect(res.status).toBe(200);
    const json = (await res.json()) as { ok: boolean; profileSynced: boolean };
    expect(json.ok).toBe(true);
    expect(json.profileSynced).toBe(false);
    expect(mockCookieSet).toHaveBeenCalledWith(
      "__session",
      "signed-session-cookie",
      expect.objectContaining({ httpOnly: true, sameSite: "lax", path: "/" })
    );
  });

  it("POST /api/auth/session still returns 401 and sets NO cookie when verifyIdToken fails", async () => {
    mockVerifyIdToken.mockRejectedValue(new Error("Firebase ID token has expired."));

    const req = new Request("http://localhost:3000/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken: "expired-firebase-id-token-123456" }),
    });

    const res = await sessionPost(req);
    expect(res.status).toBe(401);
    expect(mockCookieSet).not.toHaveBeenCalled();
  });

  it("getCurrentUserAndProfile keeps verified user when Firestore profile read throws quota error, and requireAdminUser stays fail-closed", async () => {
    mockCookieGet.mockReturnValue({ value: "valid-session-cookie" });
    mockVerifySessionCookie.mockResolvedValue({ uid: "u1", email: "user@example.com" });
    mockProfileGet.mockRejectedValue(new Error("8 RESOURCE_EXHAUSTED: Quota exceeded."));

    const auth = await getCurrentUserAndProfile();
    expect(auth.user).toEqual({ id: "u1", email: "user@example.com" });
    expect(auth.profile).toBeNull();

    const admin = await requireAdminUser();
    expect(admin).toBeNull();
  });
});
