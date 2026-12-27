import type { DesignSpec } from "@/lib/studio/spec-schema";
import type { CircuitCanvasState } from "@/lib/workspace/sim/canvas/types";
import type { PcbStudioProject } from "@/lib/pcb/types";
import { sanitizeThumbnail } from "@/lib/history/limits";

function toSvgDataUrl(svg: string): string | null {
  return sanitizeThumbnail(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
}

/**
 * Generates a compact isometric line-art thumbnail of a Concept Studio DesignSpec.
 * Runs in <2 ms with zero WebGL dependency so autosave and guest mode always get a real preview.
 */
export function makeStudioIsoThumbnail(spec: DesignSpec): string | null {
  try {
    const boxes: Array<{ x: number; y: number; z: number; w: number; h: number; d: number; stroke: string }> = [];

    for (const part of (spec.parts ?? []).slice(0, 48)) {
      const [w, h, d] = part.size;
      const [x, y, z] = part.position ?? [0, 0, 0];
      boxes.push({
        x,
        y,
        z,
        w: Math.max(4, w),
        h: Math.max(4, h),
        d: Math.max(4, d),
        stroke: "#e5a928",
      });
    }

    for (const shape of (spec.shapes ?? []).slice(0, 48)) {
      const [w, h, d] = shape.size;
      const [x, y, z] = shape.position ?? [0, 0, 0];
      boxes.push({
        x,
        y,
        z,
        w: Math.max(4, w),
        h: Math.max(4, h),
        d: Math.max(4, d),
        stroke: "#d8d8d8",
      });
    }

    if (boxes.length === 0) return null;

    const proj = (x: number, y: number, z: number): [number, number] => [
      (x - z) * 0.866,
      (x + z) * 0.5 - y,
    ];

    const pts: Array<[number, number]> = [];
    for (const b of boxes) {
      const hx = b.w / 2;
      const hy = b.h / 2;
      const hz = b.d / 2;
      for (const dx of [-hx, hx]) {
        for (const dy of [-hy, hy]) {
          for (const dz of [-hz, hz]) {
            pts.push(proj(b.x + dx, b.y + dy, b.z + dz));
          }
        }
      }
    }

    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;
    for (const [u, v] of pts) {
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const spanU = Math.max(10, maxU - minU);
    const spanV = Math.max(10, maxV - minV);
    const scale = Math.min(98 / spanU, 60 / spanV);
    const midU = (minU + maxU) / 2;
    const midV = (minV + maxV) / 2;
    const tx = (u: number) => ((u - midU) * scale + 60).toFixed(1);
    const ty = (v: number) => ((v - midV) * scale + 40).toFixed(1);

    const polys: string[] = [];
    for (const b of boxes.slice(0, 60)) {
      const hx = b.w / 2;
      const hy = b.h / 2;
      const hz = b.d / 2;
      const t0 = proj(b.x - hx, b.y + hy, b.z - hz);
      const t1 = proj(b.x + hx, b.y + hy, b.z - hz);
      const t2 = proj(b.x + hx, b.y + hy, b.z + hz);
      const t3 = proj(b.x - hx, b.y + hy, b.z + hz);
      const b2 = proj(b.x + hx, b.y - hy, b.z + hz);
      const b3 = proj(b.x - hx, b.y - hy, b.z + hz);
      const top = `${tx(t0[0])},${ty(t0[1])} ${tx(t1[0])},${ty(t1[1])} ${tx(t2[0])},${ty(t2[1])} ${tx(t3[0])},${ty(t3[1])}`;
      const front = `${tx(t3[0])},${ty(t3[1])} ${tx(t2[0])},${ty(t2[1])} ${tx(b2[0])},${ty(b2[1])} ${tx(b3[0])},${ty(b3[1])}`;
      polys.push(
        `<polygon points="${front}" fill="#141414" fill-opacity="0.7" stroke="${b.stroke}" stroke-width="0.75" />`,
        `<polygon points="${top}" fill="#1d1d1d" fill-opacity="0.8" stroke="${b.stroke}" stroke-width="0.85" />`
      );
    }

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" width="120" height="80"><rect width="120" height="80" fill="#050505"/>${polys.join("")}</svg>`;
    return toSvgDataUrl(svg);
  } catch {
    return null;
  }
}

export function makeCircuitThumbnail(state: CircuitCanvasState): string | null {
  try {
    const parts = state.parts ?? [];
    if (parts.length === 0) return null;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const p of parts) {
      minX = Math.min(minX, p.x - 40);
      maxX = Math.max(maxX, p.x + 80);
      minY = Math.min(minY, p.y - 30);
      maxY = Math.max(maxY, p.y + 60);
    }
    const spanX = Math.max(80, maxX - minX);
    const spanY = Math.max(60, maxY - minY);
    const scale = Math.min(100 / spanX, 64 / spanY);
    const mapX = (x: number) => ((x - minX) * scale + (120 - spanX * scale) / 2).toFixed(1);
    const mapY = (y: number) => ((y - minY) * scale + (80 - spanY * scale) / 2).toFixed(1);

    const wires = (state.wires ?? []).slice(0, 40).map((w) => {
      const fromPart = parts.find((p) => p.id === w.from.partId);
      const toPart = parts.find((p) => p.id === w.to.partId);
      if (!fromPart || !toPart) return "";
      return `<line x1="${mapX(fromPart.x + 12)}" y1="${mapY(fromPart.y + 12)}" x2="${mapX(toPart.x + 12)}" y2="${mapY(toPart.y + 12)}" stroke="${w.color || "#e5a928"}" stroke-width="1.2" opacity="0.85"/>`;
    });

    const rects = parts.slice(0, 30).map((p) => {
      const w = Math.max(8, (p.kind === "uno" || p.kind === "nano" ? 42 : 18) * scale);
      const h = Math.max(6, (p.kind === "uno" || p.kind === "nano" ? 30 : 12) * scale);
      return `<rect x="${mapX(p.x)}" y="${mapY(p.y)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="#161616" stroke="#e5a928" stroke-width="0.9"/>`;
    });

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" width="120" height="80"><rect width="120" height="80" fill="#050505"/>${wires.join("")}${rects.join("")}</svg>`;
    return toSvgDataUrl(svg);
  } catch {
    return null;
  }
}

export function makePcbThumbnail(project: PcbStudioProject): string | null {
  try {
    const segs = project.pcb?.outline ?? [];
    let minX = 0;
    let minY = 0;
    let maxX = 60;
    let maxY = 40;
    if (segs.length > 0) {
      minX = Infinity;
      minY = Infinity;
      maxX = -Infinity;
      maxY = -Infinity;
      for (const s of segs) {
        minX = Math.min(minX, s.x1, s.x2);
        minY = Math.min(minY, s.y1, s.y2);
        maxX = Math.max(maxX, s.x1, s.x2);
        maxY = Math.max(maxY, s.y1, s.y2);
      }
    }
    const bw = Math.max(10, maxX - minX);
    const bh = Math.max(10, maxY - minY);
    const scale = Math.min(96 / bw, 60 / bh);
    const ox = (120 - bw * scale) / 2;
    const oy = (80 - bh * scale) / 2;

    const pads = (project.pcb?.footprints ?? []).slice(0, 35).map((fp) => {
      const x = ox + (fp.x - minX) * scale;
      const y = oy + (fp.y - minY) * scale;
      return `<rect x="${(x - 3).toFixed(1)}" y="${(y - 2).toFixed(1)}" width="6" height="4" rx="0.8" fill="#e5a928" fill-opacity="0.7"/>`;
    });

    const tracks = (project.pcb?.tracks ?? []).slice(0, 45).map((t) => {
      const x1 = ox + (t.x1 - minX) * scale;
      const y1 = oy + (t.y1 - minY) * scale;
      const x2 = ox + (t.x2 - minX) * scale;
      const y2 = oy + (t.y2 - minY) * scale;
      return `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#4ade80" stroke-width="0.9" opacity="0.8"/>`;
    });

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" width="120" height="80"><rect width="120" height="80" fill="#050505"/><rect x="${ox.toFixed(1)}" y="${oy.toFixed(1)}" width="${(bw * scale).toFixed(1)}" height="${(bh * scale).toFixed(1)}" rx="3" fill="#0a2414" stroke="#e5a928" stroke-width="1"/>${tracks.join("")}${pads.join("")}</svg>`;
    return toSvgDataUrl(svg);
  } catch {
    return null;
  }
}

export function makeDxfPlateThumbnail(
  widthMm: number,
  heightMm: number,
  holeDiaMm: number,
  insetMm: number
): string | null {
  try {
    const w = Math.max(10, Number(widthMm) || 100);
    const h = Math.max(10, Number(heightMm) || 60);
    const scale = Math.min(92 / w, 58 / h);
    const ox = (120 - w * scale) / 2;
    const oy = (80 - h * scale) / 2;
    const ins = Math.max(1, Math.min(insetMm, Math.min(w, h) / 3));
    const r = Math.max(1.5, ((Number(holeDiaMm) || 3) / 2) * scale);
    const holes = [
      [ox + ins * scale, oy + ins * scale],
      [ox + (w - ins) * scale, oy + ins * scale],
      [ox + (w - ins) * scale, oy + (h - ins) * scale],
      [ox + ins * scale, oy + (h - ins) * scale],
    ]
      .map(
        ([cx, cy]) =>
          `<circle cx="${cx!.toFixed(1)}" cy="${cy!.toFixed(1)}" r="${r.toFixed(1)}" fill="#050505" stroke="#e5a928" stroke-width="0.9"/>`
      )
      .join("");
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80" width="120" height="80"><rect width="120" height="80" fill="#050505"/><rect x="${ox.toFixed(1)}" y="${oy.toFixed(1)}" width="${(w * scale).toFixed(1)}" height="${(h * scale).toFixed(1)}" rx="2" fill="#111111" stroke="#e5a928" stroke-width="1"/>${holes}</svg>`;
    return toSvgDataUrl(svg);
  } catch {
    return null;
  }
}
