function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace(/^#/, "");
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16);
    const g = parseInt(clean[1]! + clean[1]!, 16);
    const b = parseInt(clean[2]! + clean[2]!, 16);
    if ([r, g, b].some(Number.isNaN)) return null;
    return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if ([r, g, b].some(Number.isNaN)) return null;
    return [r, g, b];
  }
  return null;
}

function relativeLuminance([r, g, b]: [number, number, number]): number {
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0]! + 0.7152 * srgb[1]! + 0.0722 * srgb[2]!;
}

export function computeContrastRatio(fgHex: string, bgHex: string): number | null {
  const fg = parseHex(fgHex);
  const bg = parseHex(bgHex);
  if (!fg || !bg) return null;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

export interface ContrastCheckResult {
  ratio: number;
  allowed: boolean; // false when < 3:1
  warning: string | null;
}

export function checkColorContrast(fgHex: string, bgHex: string): ContrastCheckResult {
  const ratio = computeContrastRatio(fgHex, bgHex);
  if (ratio === null) {
    return { ratio: 0, allowed: false, warning: "Invalid hex color." };
  }
  if (ratio < 3) {
    return {
      ratio,
      allowed: false,
      warning: `Contrast ratio ${ratio}:1 is below 3:1 and refused for readability.`,
    };
  }
  if (ratio < 4.5) {
    return {
      ratio,
      allowed: true,
      warning: `Contrast ratio ${ratio}:1 is below 4.5:1; text may be hard to read.`,
    };
  }
  return { ratio, allowed: true, warning: null };
}
