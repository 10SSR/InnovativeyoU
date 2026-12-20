import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import fs from "node:fs";
import path from "node:path";
import {
  sniffCustomFileContent,
  parseStlGeometry,
} from "@/lib/custom/files";
import { checkProhibitedCustomRequest } from "@/lib/custom/prohibited";
import { computeStlEstimateInr } from "@/app/api/custom/route";

function makeBinaryStlCube(sizeMm = 10): Uint8Array {
  // 12 triangles for a cube [0, sizeMm]^3
  const tris: number[][] = [
    // bottom z=0
    [0, 0, 0, sizeMm, sizeMm, 0, sizeMm, 0, 0],
    [0, 0, 0, 0, sizeMm, 0, sizeMm, sizeMm, 0],
    // top z=sizeMm
    [0, 0, sizeMm, sizeMm, 0, sizeMm, sizeMm, sizeMm, sizeMm],
    [0, 0, sizeMm, sizeMm, sizeMm, sizeMm, 0, sizeMm, sizeMm],
    // front y=0
    [0, 0, 0, sizeMm, 0, 0, sizeMm, 0, sizeMm],
    [0, 0, 0, sizeMm, 0, sizeMm, 0, 0, sizeMm],
    // back y=sizeMm
    [0, sizeMm, 0, sizeMm, sizeMm, sizeMm, sizeMm, sizeMm, 0],
    [0, sizeMm, 0, 0, sizeMm, sizeMm, sizeMm, sizeMm, sizeMm],
    // left x=0
    [0, 0, 0, 0, 0, sizeMm, 0, sizeMm, sizeMm],
    [0, 0, 0, 0, sizeMm, sizeMm, 0, sizeMm, 0],
    // right x=sizeMm
    [sizeMm, 0, 0, sizeMm, sizeMm, sizeMm, sizeMm, 0, sizeMm],
    [sizeMm, 0, 0, sizeMm, sizeMm, 0, sizeMm, sizeMm, sizeMm],
  ];

  const buf = new ArrayBuffer(84 + tris.length * 50);
  const view = new DataView(buf);
  view.setUint32(80, tris.length, true);
  let offset = 84;
  for (const t of tris) {
    for (let i = 0; i < 9; i++) {
      view.setFloat32(offset + 12 + i * 4, t[i]!, true);
    }
    offset += 50;
  }
  return new Uint8Array(buf);
}

describe("Part B: Custom Projects Files, Prohibited Gate & Pricing", () => {
  it("1. validates binary STL magic structure and computes real dimensions & volume", () => {
    const stl = makeBinaryStlCube(20); // 20x20x20 mm = 8 cm^3
    const sniff = sniffCustomFileContent("enclosure.stl", stl);
    expect(sniff.valid).toBe(true);

    const metrics = parseStlGeometry(stl);
    expect(metrics).not.toBeNull();
    expect(metrics?.dimensionsMm).toEqual({ x: 20, y: 20, z: 20 });
    expect(metrics?.volumeCm3).toBe(8);
    expect(metrics?.triangleCount).toBe(12);
  });

  it("2. rejects disallowed extensions and spoofed file content on server", () => {
    const exeRes = sniffCustomFileContent("payload.exe", new Uint8Array([0x4d, 0x5a, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
    expect(exeRes.valid).toBe(false);

    // PNG bytes renamed to .stl
    const fakeStl = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0]);
    const spoofRes = sniffCustomFileContent("fake.stl", fakeStl);
    expect(spoofRes.valid).toBe(false);

    // SVG with <script>
    const badSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(sniffCustomFileContent("evil.svg", badSvg).valid).toBe(false);
  });

  it("4. flags prohibited weapon and trademarked requests for needs_review", () => {
    const weapon = checkProhibitedCustomRequest({
      title: "Custom AR lower receiver",
      description: "Print a firearm lower receiver in nylon",
    });
    expect(weapon.flagged).toBe(true);

    const ip = checkProhibitedCustomRequest({
      title: "Batman mask",
      description: "Full size wearable helmet",
    });
    expect(ip.flagged).toBe(true);

    const legit = checkProhibitedCustomRequest({
      title: "ESP32 Weather Enclosure",
      description: "Snap-fit outdoor sensor box with mounting tabs",
    });
    expect(legit.flagged).toBe(false);
  });

  it("5. enforces owner and admin rules in firestore.rules and storage.rules", () => {
    const fsRules = fs.readFileSync(path.join(process.cwd(), "firestore.rules"), "utf8");
    const stRules = fs.readFileSync(path.join(process.cwd(), "storage.rules"), "utf8");

    expect(fsRules).toContain("match /custom_requests/{requestId}");
    expect(fsRules).toContain("isOwner(resource.data.userId) || isAdmin()");
    expect(fsRules).toContain("match /users/{userId}/guides/{guideId}");

    expect(stRules).toContain("match /guides/{userId}/{allPaths=**}");
    expect(stRules).toContain("match /custom/{userId}/{allPaths=**}");
  });

  it("7. returns null price when no rate card exists and computes estimate from STL volume when configured", () => {
    expect(computeStlEstimateInr(8, 2, null)).toBeNull();
    const est = computeStlEstimateInr(8, 2, {
      perCm3Inr: 15,
      minimumChargeInr: 150,
    });
    expect(est).toBe(240); // 8 * 15 * 2 = 240 >= 150
  });
});
