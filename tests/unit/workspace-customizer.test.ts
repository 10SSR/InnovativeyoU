import { describe, expect, it, vi } from "vitest";
import { checkColorContrast } from "@/lib/workspace/customizer/contrast";
import {
  bringAllWindowsBack,
  clampLayoutToViewport,
  snapToGrid,
} from "@/lib/workspace/customizer/geometry";
import { detectImageMimeByBytes } from "@/lib/workspace/customizer/image-validation";
import { createDefaultLayout } from "@/lib/workspace/customizer/presets";

const mockGetCurrentUserAndProfile = vi.fn();
vi.mock("@/lib/security/auth", () => ({
  getCurrentUserAndProfile: (...args: unknown[]) => mockGetCurrentUserAndProfile(...args),
}));
vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({}),
  getAdminStorage: () => ({}),
}));

describe("Phase 5: Customizable Workspace System", () => {
  it("enforces WCAG contrast rules (refuses < 3:1, warns < 4.5:1)", () => {
    const refused = checkColorContrast("#777777", "#666666");
    expect(refused.allowed).toBe(false);
    expect(refused.ratio).toBeLessThan(3);

    const warned = checkColorContrast("#686868", "#0e1014");
    expect(warned.allowed).toBe(true);
    expect(warned.warning).toContain("4.5:1");

    const ok = checkColorContrast("#f3ece0", "#0e1014");
    expect(ok.allowed).toBe(true);
    expect(ok.warning).toBeNull();
  });

  it("clamps large-screen layout into small viewport and brings all windows back", () => {
    const layout = createDefaultLayout();
    layout.widgets[0]!.x = 1800;
    layout.widgets[0]!.y = 1200;
    layout.widgets[0]!.hidden = true;
    layout.widgets[0]!.minimized = true;

    const clamped = clampLayoutToViewport(layout.widgets, { width: 800, height: 600 });
    expect(clamped[0]!.x + clamped[0]!.w).toBeLessThanOrEqual(800);
    expect(clamped[0]!.y + clamped[0]!.h).toBeLessThanOrEqual(600);

    const restored = bringAllWindowsBack(layout.widgets, { width: 800, height: 600 });
    expect(restored[0]!.hidden).toBe(false);
    expect(restored[0]!.minimized).toBe(false);
    expect(restored[0]!.x).toBeLessThan(800);
  });

  it("snaps coordinates to grid when enabled", () => {
    expect(snapToGrid(23, 16, true)).toBe(16);
    expect(snapToGrid(25, 16, true)).toBe(32);
    expect(snapToGrid(23, 16, false)).toBe(23);
  });

  it("detects genuine JPG/PNG/WebP by magic bytes and rejects renamed .exe", () => {
    // PE/MZ executable header ("MZ...")
    const exeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0, 0, 0, 0]);
    expect(detectImageMimeByBytes(exeBytes)).toBeNull();

    // PNG header
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(detectImageMimeByBytes(pngBytes)).toBe("image/png");

    // JPEG header
    const jpgBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(detectImageMimeByBytes(jpgBytes)).toBe("image/jpeg");

    // WebP header
    const webpBytes = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(detectImageMimeByBytes(webpBytes)).toBe("image/webp");
  });

  it("rejects renamed .exe upload on /api/workspace/background and low contrast on /api/workspace/layouts", async () => {
    const { POST: bgPost } = await import("@/app/api/workspace/background/route");
    const { POST: layoutPost } = await import("@/app/api/workspace/layouts/route");

    mockGetCurrentUserAndProfile.mockResolvedValue({ user: { id: "u1" }, profile: null });

    const fakePngFile = new File(
      [new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0, 0, 0, 0])],
      "malware.png",
      { type: "image/png" }
    );
    const fd = new FormData();
    fd.append("file", fakePngFile);
    const bgRes = await bgPost(new Request("http://localhost/api/workspace/background", { method: "POST", body: fd }));
    expect(bgRes.status).toBe(400);

    const layoutRes = await layoutPost(
      new Request("http://localhost/api/workspace/layouts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: "l1",
          name: "Bad Contrast",
          mode: "grid",
          locked: false,
          gridSize: 16,
          widgets: [],
          style: { textColor: "#222222", panelBgColor: "#111111" },
        }),
      })
    );
    expect(layoutRes.status).toBe(400);
  });
});
