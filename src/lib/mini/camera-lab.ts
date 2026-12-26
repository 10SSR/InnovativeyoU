export interface HsvRange {
  hMin: number; // 0..180 OpenCV scale
  hMax: number;
  sMin: number; // 0..255
  vMin: number; // 0..255
}

export interface BlobResult {
  found: boolean;
  cx: number;
  cy: number;
  areaPx: number;
}

export function rgbToOpenCvHsv(r: number, g: number, b: number): [number, number, number] {
  const rf = r / 255;
  const gf = g / 255;
  const bf = b / 255;
  const max = Math.max(rf, gf, bf);
  const min = Math.min(rf, gf, bf);
  const d = max - min;

  let h = 0;
  if (d > 1e-6) {
    if (max === rf) h = ((gf - bf) / d) % 6;
    else if (max === gf) h = (bf - rf) / d + 2;
    else h = (rf - gf) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [Math.round(h / 2), Math.round(s * 255), Math.round(max * 255)];
}

export function detectColorBlob(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  range: HsvRange
): BlobResult {
  let sumX = 0;
  let sumY = 0;
  let count = 0;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const [h, s, v] = rgbToOpenCvHsv(rgba[idx]!, rgba[idx + 1]!, rgba[idx + 2]!);
      if (h >= range.hMin && h <= range.hMax && s >= range.sMin && v >= range.vMin) {
        sumX += x;
        sumY += y;
        count += 1;
      }
    }
  }

  if (count === 0) return { found: false, cx: 0, cy: 0, areaPx: 0 };
  return {
    found: true,
    cx: Math.round(sumX / count),
    cy: Math.round(sumY / count),
    areaPx: count,
  };
}

export function generateOpenCvCode(range: HsvRange): string {
  return `# Starter OpenCV HSV colour tracker — test on your hardware
import cv2
import numpy as np

lower = np.array([${range.hMin}, ${range.sMin}, ${range.vMin}])
upper = np.array([${range.hMax}, 255, 255])

cap = cv2.VideoCapture(0)
while True:
    ok, frame = cap.read()
    if not ok:
        break
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    mask = cv2.inRange(hsv, lower, upper)
    m = cv2.moments(mask)
    if m["m00"] > 0:
        cx, cy = int(m["m10"] / m["m00"]), int(m["m01"] / m["m00"])
        cv2.circle(frame, (cx, cy), 8, (0, 255, 0), 2)
    cv2.imshow("tracker", frame)
    if cv2.waitKey(1) & 0xFF == 27:
        break
cap.release()
cv2.destroyAllWindows()
`;
}
