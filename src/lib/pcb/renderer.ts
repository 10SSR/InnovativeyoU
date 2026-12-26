/**
 * Viewport math and high-performance Canvas2D renderer utilities for PCB Studio.
 * Supports smooth pan/zoom about cursor, layer culling, LOD text, and FPS measurement.
 */

import type { BBox, Vec2 } from "./geometry";

export interface Viewport {
  /** World X (mm) at screen center */
  cx: number;
  /** World Y (mm) at screen center */
  cy: number;
  /** Pixels per millimeter */
  zoom: number;
}

export function screenToWorld(vp: Viewport, sx: number, sy: number, width: number, height: number): Vec2 {
  return {
    x: vp.cx + (sx - width / 2) / vp.zoom,
    y: vp.cy + (sy - height / 2) / vp.zoom,
  };
}

export function worldToScreen(vp: Viewport, wx: number, wy: number, width: number, height: number): Vec2 {
  return {
    x: width / 2 + (wx - vp.cx) * vp.zoom,
    y: height / 2 + (wy - vp.cy) * vp.zoom,
  };
}

export function zoomAtScreenPoint(
  vp: Viewport,
  factor: number,
  sx: number,
  sy: number,
  width: number,
  height: number,
  minZoom = 0.5,
  maxZoom = 300
): Viewport {
  const before = screenToWorld(vp, sx, sy, width, height);
  const nextZoom = Math.max(minZoom, Math.min(maxZoom, vp.zoom * factor));
  return {
    zoom: nextZoom,
    cx: before.x - (sx - width / 2) / nextZoom,
    cy: before.y - (sy - height / 2) / nextZoom,
  };
}

export function fitViewportToBBox(bbox: BBox, width: number, height: number, paddingFrac = 0.85): Viewport {
  const bw = Math.max(1, bbox.maxX - bbox.minX);
  const bh = Math.max(1, bbox.maxY - bbox.minY);
  const zoom = Math.max(1, Math.min(200, Math.min((width * paddingFrac) / bw, (height * paddingFrac) / bh)));
  return {
    cx: (bbox.minX + bbox.maxX) / 2,
    cy: (bbox.minY + bbox.maxY) / 2,
    zoom,
  };
}

export function visibleWorldBBox(vp: Viewport, width: number, height: number): BBox {
  const hw = width / (2 * vp.zoom);
  const hh = height / (2 * vp.zoom);
  return {
    minX: vp.cx - hw,
    minY: vp.cy - hh,
    maxX: vp.cx + hw,
    maxY: vp.cy + hh,
  };
}

/** Draw dot/line grid on a Canvas2D context using viewport */
export function drawGrid(
  ctx: CanvasRenderingContext2D,
  vp: Viewport,
  width: number,
  height: number,
  gridMm: number,
  color = "rgba(148,163,184,0.22)",
  originColor = "rgba(234,179,8,0.45)"
): void {
  const pxStep = gridMm * vp.zoom;
  let step = gridMm;
  while (step * vp.zoom < 10) step *= 2;
  if (pxStep < 4 && step * vp.zoom < 8) return;

  const box = visibleWorldBBox(vp, width, height);
  const startX = Math.floor(box.minX / step) * step;
  const startY = Math.floor(box.minY / step) * step;

  ctx.fillStyle = color;
  for (let x = startX; x <= box.maxX; x += step) {
    const sx = width / 2 + (x - vp.cx) * vp.zoom;
    for (let y = startY; y <= box.maxY; y += step) {
      const sy = height / 2 + (y - vp.cy) * vp.zoom;
      ctx.fillRect(sx - 0.75, sy - 0.75, 1.5, 1.5);
    }
  }

  // Draw origin crosshair
  const ox = width / 2 + (0 - vp.cx) * vp.zoom;
  const oy = height / 2 + (0 - vp.cy) * vp.zoom;
  ctx.strokeStyle = originColor;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(ox - 10, oy);
  ctx.lineTo(ox + 10, oy);
  ctx.moveTo(ox, oy - 10);
  ctx.lineTo(ox, oy + 10);
  ctx.stroke();
}

/** Simple FPS ring buffer helper */
export class FpsTracker {
  private times: number[] = [];
  tick(now = performance.now()): number {
    this.times.push(now);
    while (this.times.length > 0 && now - this.times[0]! > 1000) this.times.shift();
    return this.times.length;
  }
}
