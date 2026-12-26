import { describe, expect, it } from "vitest";
import { detectColorBlob, generateOpenCvCode, rgbToOpenCvHsv } from "@/lib/mini/camera-lab";

describe("Mini Phase 8: Camera Lab HSV Tracker", () => {
  it("converts pure blue RGB to OpenCV HSV hue ~120", () => {
    const [h, s, v] = rgbToOpenCvHsv(0, 0, 255);
    expect(h).toBe(120);
    expect(s).toBe(255);
    expect(v).toBe(255);
  });

  it("finds a synthetic blue blob at the exact centroid", () => {
    const w = 10;
    const h = 10;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let y = 2; y <= 4; y++) {
      for (let x = 6; x <= 8; x++) {
        const i = (y * w + x) * 4;
        rgba[i] = 0;
        rgba[i + 1] = 0;
        rgba[i + 2] = 255;
        rgba[i + 3] = 255;
      }
    }
    const res = detectColorBlob(rgba, w, h, { hMin: 100, hMax: 130, sMin: 150, vMin: 150 });
    expect(res.found).toBe(true);
    expect(res.cx).toBe(7);
    expect(res.cy).toBe(3);
    expect(res.areaPx).toBe(9);
    expect(generateOpenCvCode({ hMin: 100, hMax: 130, sMin: 150, vMin: 150 })).toContain("cv2.inRange");
  });
});
