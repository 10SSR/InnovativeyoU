import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  checkSandboxPolicy,
  compileSketch,
  parseCompilerDiagnostics,
} from "@/lib/workspace/code/compile-service";
import { ARDUINO_COMPLETIONS, CODE_SNIPPETS } from "@/lib/workspace/code/snippets";

const mockGetCurrentUserAndProfile = vi.fn();
vi.mock("@/lib/security/auth", () => ({
  getCurrentUserAndProfile: (...args: unknown[]) => mockGetCurrentUserAndProfile(...args),
}));

describe("Phase 6: Code Studio Compile & Sandbox", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.COMPILE_SERVICE_URL;
  });

  it("blocks network headers, system() calls, and oversized sketches", () => {
    expect(checkSandboxPolicy("#include <sys/socket.h>\nvoid setup(){}").allowed).toBe(false);
    expect(checkSandboxPolicy('void setup(){ system("rm -rf /"); }').allowed).toBe(false);
    expect(checkSandboxPolicy("a".repeat(130 * 1024)).allowed).toBe(false);
    expect(checkSandboxPolicy("void setup(){ pinMode(13, OUTPUT); }\nvoid loop(){}").allowed).toBe(
      true
    );
  });

  it("parses compiler errors and warnings with exact line and column numbers", () => {
    const stderr = [
      "/tmp/sketch/sketch.ino:4:3: error: 'unknownVar' was not declared in this scope",
      "/tmp/sketch/sketch.ino:7:12: warning: unused variable 'x'",
    ].join("\n");

    const diags = parseCompilerDiagnostics(stderr);
    expect(diags).toHaveLength(2);
    expect(diags[0]).toEqual({
      line: 4,
      column: 3,
      severity: "error",
      message: "'unknownVar' was not declared in this scope",
    });
    expect(diags[1]?.severity).toBe("warning");
    expect(diags[1]?.line).toBe(7);
  });

  it("returns sandbox error without executing when code violates policy", async () => {
    const res = await compileSketch({
      code: '#include <sys/socket.h>\nvoid setup(){}',
      boardFqbn: "arduino:avr:uno",
    });
    expect(res.ok).toBe(false);
    expect(res.error).toContain("Network headers are blocked");
  });

  it("rejects guest requests on /api/workspace/compile and blocks sandbox violations", async () => {
    const { POST } = await import("@/app/api/workspace/compile/route");

    mockGetCurrentUserAndProfile.mockResolvedValueOnce({ user: null, profile: null });
    const guestRes = await POST(
      new Request("http://localhost/api/workspace/compile", {
        method: "POST",
        body: JSON.stringify({ code: "void setup(){}" }),
      })
    );
    expect(guestRes.status).toBe(401);

    mockGetCurrentUserAndProfile.mockResolvedValueOnce({ user: { id: "u1" }, profile: null });
    const badRes = await POST(
      new Request("http://localhost/api/workspace/compile", {
        method: "POST",
        body: JSON.stringify({ code: 'void setup(){ system("whoami"); }' }),
      })
    );
    expect(badRes.status).toBe(422);
  });

  it("provides Arduino snippets and API completions", () => {
    expect(CODE_SNIPPETS.length).toBeGreaterThanOrEqual(4);
    expect(ARDUINO_COMPLETIONS.some((c) => c.label === "digitalWrite")).toBe(true);
  });
});
