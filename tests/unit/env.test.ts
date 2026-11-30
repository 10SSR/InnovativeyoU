import { describe, it, expect, vi } from "vitest";
import { parseClientEnv } from "@/lib/env.client";

vi.mock("server-only", () => ({}));

describe("Environment Variable Validation", () => {
  it("throws a clear error listing missing client variables", () => {
    expect(() => parseClientEnv({})).toThrowError(/NEXT_PUBLIC_APP_URL/);
    expect(() => parseClientEnv({})).toThrowError(/NEXT_PUBLIC_FIREBASE_API_KEY/);
  });

  it("parses valid client env variables", () => {
    const parsed = parseClientEnv({
      NEXT_PUBLIC_APP_URL: "https://innovativeyou.in",
      NEXT_PUBLIC_APP_NAME: "InnovativeyoU",
      NEXT_PUBLIC_FIREBASE_API_KEY: "AIzaSyTest",
      NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN: "innovativeyou.firebaseapp.com",
      NEXT_PUBLIC_FIREBASE_PROJECT_ID: "innovativeyou",
      NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET: "innovativeyou.firebasestorage.app",
      NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID: "1234567890",
      NEXT_PUBLIC_FIREBASE_APP_ID: "1:1234567890:web:abc",
      NEXT_PUBLIC_RAZORPAY_KEY_ID: "rzp_test_123",
      NEXT_PUBLIC_ENABLE_COD: "false",
    });
    expect(parsed.NEXT_PUBLIC_ENABLE_COD).toBe(false);
    expect(parsed.NEXT_PUBLIC_APP_NAME).toBe("InnovativeyoU");
  });

  it("throws a clear error listing missing server variables", async () => {
    const { parseServerEnv } = await import("@/lib/env");
    expect(() => parseServerEnv({})).toThrowError(/GEMINI_API_KEY/);
    expect(() => parseServerEnv({})).toThrowError(/FIREBASE_PRIVATE_KEY/);
  });
});
