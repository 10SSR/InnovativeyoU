import { beforeEach, describe, expect, it, vi } from "vitest";

const mockAdd = vi.fn();
const mockSendContactEmail = vi.fn();

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({
    collection: () => ({ add: mockAdd }),
  }),
}));

vi.mock("@/lib/email/resend", () => ({
  sendContactNotificationEmail: (...args: unknown[]) => mockSendContactEmail(...args),
}));

vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimit: async () => true,
  getClientIp: () => "127.0.0.1",
}));

describe("POST /api/contact", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdd.mockResolvedValue({ id: "msg_1" });
    mockSendContactEmail.mockResolvedValue(undefined);
  });

  it("persists message and triggers notification email on valid input", async () => {
    const { POST } = await import("@/app/api/contact/route");
    const payload = {
      name: "Aarav",
      email: "aarav@example.com",
      subject: "Lab quote",
      message: "Looking for 25 Arduino Starter kits for our college lab.",
    };
    const res = await POST(
      new Request("http://localhost:3000/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })
    );
    expect(res.status).toBe(201);
    expect(mockAdd).toHaveBeenCalledTimes(1);
    expect(mockSendContactEmail).toHaveBeenCalledWith(payload);
  });

  it("rejects invalid email or short message without writing or emailing", async () => {
    const { POST } = await import("@/app/api/contact/route");
    const res = await POST(
      new Request("http://localhost:3000/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "A",
          email: "not-an-email",
          subject: "Hi",
          message: "short",
        }),
      })
    );
    expect(res.status).toBe(400);
    expect(mockAdd).not.toHaveBeenCalled();
    expect(mockSendContactEmail).not.toHaveBeenCalled();
  });
});
