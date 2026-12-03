import { describe, it, expect, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";

const mockCheckAiAccessAndIncrement = vi.fn();
const mockRefundAiUsage = vi.fn();
const mockIsGuestQuotaExhausted = vi.fn();
const mockAppendConversationTurn = vi.fn();
const mockListConversations = vi.fn();
const mockGetCurrentUserAndProfile = vi.fn();
const mockGetGuestIdFromCookies = vi.fn();
const mockGenerateContent = vi.fn();

vi.mock("server-only", () => ({}));

vi.mock("@/lib/security/auth", () => ({
  getCurrentUserAndProfile: (...args: unknown[]) => mockGetCurrentUserAndProfile(...args),
}));

vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimit: vi.fn(async () => true),
  getClientIp: vi.fn(() => "203.0.113.42"),
}));

vi.mock("@/lib/ai/guest-identity", () => ({
  GUEST_COOKIE_NAME: "iyou_guest_id",
  generateGuestId: () => "generated-guest-id-1234",
  getGuestCookieOptions: () => ({ httpOnly: true, path: "/" }),
  getGuestIdFromCookies: (...args: unknown[]) => mockGetGuestIdFromCookies(...args),
  hashClientIp: (ip: string) => `hashed:${ip}`,
}));

vi.mock("@/lib/ai/rate-limit", () => ({
  checkAiAccessAndIncrement: (...args: unknown[]) => mockCheckAiAccessAndIncrement(...args),
  refundAiUsage: (...args: unknown[]) => mockRefundAiUsage(...args),
  isGuestQuotaExhausted: (...args: unknown[]) => mockIsGuestQuotaExhausted(...args),
  estimateTokenCount: () => 10,
  recordEstimatedTokenUsage: vi.fn(async () => {}),
}));

vi.mock("@/lib/ai/conversations", () => ({
  appendConversationTurn: (...args: unknown[]) => mockAppendConversationTurn(...args),
  buildGeminiContents: vi.fn((_h: unknown, msg: string) => [{ role: "user", parts: [{ text: msg }] }]),
  getConversationWithMessages: vi.fn(async () => null),
  listConversations: (...args: unknown[]) => mockListConversations(...args),
}));

vi.mock("@/lib/firebase/admin", () => ({
  isFirebaseAdminConfigured: () => false,
  getAdminDb: () => null,
}));

vi.mock("@google/genai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@google/genai")>();
  return {
    ...actual,
    GoogleGenAI: class {
      models = {
        generateContent: (...args: unknown[]) => mockGenerateContent(...args),
        generateContentStream: vi.fn(),
      };
    },
  };
});

import { POST as chatPost } from "@/app/api/ai/chat/route";
import { GET as conversationsGet } from "@/app/api/ai/conversations/route";

describe("AI Chat & Conversations Route Enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.GEMINI_API_KEY = "test-key";
    process.env.GEMINI_MODEL = "gemini-2.5-flash";
    mockGetCurrentUserAndProfile.mockResolvedValue({ user: null, profile: null });
    mockGetGuestIdFromCookies.mockResolvedValue("guest-cookie-abc-1234");
    mockListConversations.mockResolvedValue([]);
  });

  it("returns 403 SIGNUP_REQUIRED with no usage numbers when guest quota is exhausted", async () => {
    mockCheckAiAccessAndIncrement.mockResolvedValue({
      allowed: false,
      reason: "guest_quota_exhausted",
      degraded: false,
    });

    const req = new Request("http://localhost/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Hello 6th message", history: [] }),
    });

    const res = await chatPost(req);
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({ code: "SIGNUP_REQUIRED" });
    expect(JSON.stringify(body)).not.toMatch(/\d/);
  });

  it("refunds usage and does not save history when Gemini errors", async () => {
    mockCheckAiAccessAndIncrement.mockResolvedValue({
      allowed: true,
      degraded: false,
    });
    mockGenerateContent.mockRejectedValue(new Error("Gemini upstream error"));

    const req = new Request("http://localhost/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: "Will this fail?", history: [] }),
    });

    const res = await chatPost(req);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('"type":"error"');
    expect(mockRefundAiUsage).toHaveBeenCalledTimes(1);
    expect(mockAppendConversationTurn).not.toHaveBeenCalled();
  });

  it("returns SIGNUP_REQUIRED on GET /api/ai/conversations when guest is exhausted and never for signed-in users", async () => {
    mockIsGuestQuotaExhausted.mockResolvedValue(true);

    const guestRes = await conversationsGet(new Request("http://localhost/api/ai/conversations"));
    const guestBody = await guestRes.json();
    expect(guestBody.isAuthenticated).toBe(false);
    expect(guestBody.code).toBe("SIGNUP_REQUIRED");
    expect(JSON.stringify(guestBody)).not.toMatch(/\d/);

    mockGetCurrentUserAndProfile.mockResolvedValue({
      user: { id: "user-123" },
      profile: null,
    });
    const userRes = await conversationsGet(new Request("http://localhost/api/ai/conversations"));
    const userBody = await userRes.json();
    expect(userBody.isAuthenticated).toBe(true);
    expect(userBody.code).toBeUndefined();
  });

  it("keeps sign-up modal copy free of any numbers", () => {
    const modalPath = path.resolve(process.cwd(), "src/components/ai/signup-gate-modal.tsx");
    const source = fs.readFileSync(modalPath, "utf8");
    const copyLines = [
      "Create a free account to keep building",
      "Your conversation and ideas will be saved, and you can pick up right where you left off.",
      "Sign up free",
      "Sign in",
    ];
    for (const line of copyLines) {
      expect(source).toContain(line);
      expect(line).not.toMatch(/\d/);
    }
  });
});
