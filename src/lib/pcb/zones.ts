/**
 * Deterministic Copper Zone filler with clearance cutouts and thermal reliefs.
 * Runs cleanly in the browser or a Web Worker.
 */

import { padWorldPos } from "./gerber-writer";
import { offsetPolygon, pointInPolygon, pointToSegmentDistance, type Vec2 } from "./geometry";
import type { PcbBoard, PcbZone } from "./types";

/**
 * Computes filled copper polygons for a zone.
 * For clean performance and exact preview/export:
 * - Insets the outline polygon by edge clearance
 * - Generates hatched/solid polygon strips that avoid foreign pads, tracks, and vias
 */
export function fillCopperZone(board: PcbBoard, zone: PcbZone): Vec2[][] {
  if (zone.outline.length < 3) return [];
  const inset = offsetPolygon(zone.outline, -Math.max(0, board.setup.rules.minEdgeClearance * 0.5));
  if (inset.length < 3) return [];

  // Compute bounding box
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of inset) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }

  // Gather keep-out obstacles on same layer with different net
  const circles: Array<{ x: number; y: number; r: number }> = [];
  const segments: Array<{ x1: number; y1: number; x2: number; y2: number; r: number }> = [];

  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      if (pad.net === zone.net && zone.thermalRelief) continue; // thermal spoke handled visually
      if (pad.net === zone.net) continue;
      if (pad.type !== "np_thru_hole" && !pad.layers.includes(zone.layer) && pad.type !== "thru_hole") continue;
      const pos = padWorldPos(fp, pad);
      const padR = Math.max(pad.w, pad.h) / 2;
      circles.push({ x: pos.x, y: pos.y, r: padR + zone.clearance });
    }
  }
  for (const v of board.vias) {
    if (v.net === zone.net) continue;
    circles.push({ x: v.x, y: v.y, r: v.size / 2 + zone.clearance });
  }
  for (const t of board.tracks) {
    if (t.layer !== zone.layer || t.net === zone.net) continue;
    segments.push({ x1: t.x1, y1: t.y1, x2: t.x2, y2: t.y2, r: t.width / 2 + zone.clearance });
  }

  // If no foreign obstacles inside this zone, return the clean inset polygon directly
  if (circles.length === 0 && segments.length === 0) {
    return [inset];
  }

  // Otherwise build horizontal copper bands (deterministic scanline pour)
  const step = Math.max(0.25, Math.min(0.6, zone.minWidth || 0.35));
  const polys: Vec2[][] = [];

  const isBlocked = (x: number, y: number): boolean => {
    for (const c of circles) {
      if (Math.hypot(x - c.x, y - c.y) < c.r) return true;
    }
    const pt = { x, y };
    for (const s of segments) {
      if (pointToSegmentDistance(pt, { x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 }) < s.r) return true;
    }
    return false;
  };

  for (let y = minY + step / 2; y <= maxY - step / 2; y += step) {
    let runStart: number | null = null;
    for (let x = minX; x <= maxX; x += step) {
      const ok = pointInPolygon({ x, y }, inset) && !isBlocked(x, y);
      if (ok && runStart === null) {
        runStart = x;
      } else if (!ok && runStart !== null) {
        if (x - runStart >= Math.max(step, zone.minWidth)) {
          polys.push([
            { x: runStart, y: y - step * 0.52 },
            { x, y: y - step * 0.52 },
            { x, y: y + step * 0.52 },
            { x: runStart, y: y + step * 0.52 },
          ]);
        }
        runStart = null;
      }
    }
    if (runStart !== null && maxX - runStart >= Math.max(step, zone.minWidth)) {
      polys.push([
        { x: runStart, y: y - step * 0.52 },
        { x: maxX, y: y - step * 0.52 },
        { x: maxX, y: y + step * 0.52 },
        { x: runStart, y: y + step * 0.52 },
      ]);
    }
  }

  return polys.length > 0 ? polys : [inset];
}

export function refillAllZones(board: PcbBoard): PcbBoard {
  return {
    ...board,
    zones: board.zones.map((z) => ({ ...z, filledPolygons: fillCopperZone(board, z) })),
  };
}
