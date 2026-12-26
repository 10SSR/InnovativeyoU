/**
 * 2D Geometry primitives and exact distance/containment/boolean helpers
 * for PCB Studio (coordinates in mm; exact comparisons via rounding/epsilon).
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface BBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export const EPS = 1e-6;

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(b.x - a.x, b.y - a.y);
}

export function distSq(a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return dx * dx + dy * dy;
}

export function rotatePoint(p: Vec2, angleDeg: number, origin: Vec2 = { x: 0, y: 0 }): Vec2 {
  if (angleDeg === 0) return { x: p.x, y: p.y };
  const rad = (angleDeg * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  return {
    x: origin.x + dx * c - dy * s,
    y: origin.y + dx * s + dy * c,
  };
}

export function bboxEmpty(): BBox {
  return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
}

export function bboxFromPoints(points: Vec2[], pad = 0): BBox {
  if (points.length === 0) return { minX: 0, minY: 0, maxX: 0, maxY: 0 };
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}

export function bboxExpand(b: BBox, pad: number): BBox {
  return {
    minX: b.minX - pad,
    minY: b.minY - pad,
    maxX: b.maxX + pad,
    maxY: b.maxY + pad,
  };
}

export function bboxUnion(a: BBox, b: BBox): BBox {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export function bboxIntersects(a: BBox, b: BBox): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY;
}

export function bboxContainsPoint(b: BBox, p: Vec2): boolean {
  return p.x >= b.minX && p.x <= b.maxX && p.y >= b.minY && p.y <= b.maxY;
}

export function bboxArea(b: BBox): number {
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  return w > 0 && h > 0 ? w * h : 0;
}

/** Closest distance from point p to segment (a, b) */
export function pointToSegmentDistance(p: Vec2, a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= EPS * EPS) return dist(p, a);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

export function closestPointOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= EPS * EPS) return { x: a.x, y: a.y };
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  return { x: a.x + t * dx, y: a.y + t * dy };
}

function orient(a: Vec2, b: Vec2, c: Vec2): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function onSegment(a: Vec2, b: Vec2, p: Vec2): boolean {
  return (
    Math.min(a.x, b.x) - EPS <= p.x &&
    p.x <= Math.max(a.x, b.x) + EPS &&
    Math.min(a.y, b.y) - EPS <= p.y &&
    p.y <= Math.max(a.y, b.y) + EPS
  );
}

export function segmentsIntersect(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): boolean {
  const o1 = orient(a1, a2, b1);
  const o2 = orient(a1, a2, b2);
  const o3 = orient(b1, b2, a1);
  const o4 = orient(b1, b2, a2);

  if ((o1 > EPS && o2 < -EPS) || (o1 < -EPS && o2 > EPS)) {
    if ((o3 > EPS && o4 < -EPS) || (o3 < -EPS && o4 > EPS)) return true;
  }
  if (Math.abs(o1) <= EPS && onSegment(a1, a2, b1)) return true;
  if (Math.abs(o2) <= EPS && onSegment(a1, a2, b2)) return true;
  if (Math.abs(o3) <= EPS && onSegment(b1, b2, a1)) return true;
  if (Math.abs(o4) <= EPS && onSegment(b1, b2, a2)) return true;
  return false;
}

/** Minimum Euclidean distance between segments (a1,a2) and (b1,b2) */
export function segmentToSegmentDistance(a1: Vec2, a2: Vec2, b1: Vec2, b2: Vec2): number {
  if (segmentsIntersect(a1, a2, b1, b2)) return 0;
  return Math.min(
    pointToSegmentDistance(a1, b1, b2),
    pointToSegmentDistance(a2, b1, b2),
    pointToSegmentDistance(b1, a1, a2),
    pointToSegmentDistance(b2, a1, a2)
  );
}

/** Signed area of polygon (positive = CCW in math coords, negative = CW) */
export function polygonSignedArea(poly: Vec2[]): number {
  if (poly.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

export function polygonArea(poly: Vec2[]): number {
  return Math.abs(polygonSignedArea(poly));
}

/** Ray-casting point-in-polygon test */
export function pointInPolygon(p: Vec2, poly: Vec2[]): boolean {
  if (poly.length < 3) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i]!.x;
    const yi = poly[i]!.y;
    const xj = poly[j]!.x;
    const yj = poly[j]!.y;
    const intersect =
      yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi || EPS) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function pointToPolygonEdgeDistance(p: Vec2, poly: Vec2[]): number {
  if (poly.length === 0) return Infinity;
  if (poly.length === 1) return dist(p, poly[0]!);
  let minD = Infinity;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i]!;
    const b = poly[(i + 1) % poly.length]!;
    const d = pointToSegmentDistance(p, a, b);
    if (d < minD) minD = d;
  }
  return minD;
}

/**
 * Simple miter-clamped polygon offset (positive delta expands CCW polygon outward,
 * negative delta shrinks CCW polygon inward).
 */
export function offsetPolygon(poly: Vec2[], delta: number): Vec2[] {
  const n = poly.length;
  if (n < 3) return poly.map((p) => ({ ...p }));
  const ccw = polygonSignedArea(poly) >= 0;
  const dir = ccw ? 1 : -1;
  const out: Vec2[] = [];

  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n]!;
    const curr = poly[i]!;
    const next = poly[(i + 1) % n]!;

    const e1x = curr.x - prev.x;
    const e1y = curr.y - prev.y;
    const l1 = Math.hypot(e1x, e1y) || 1;
    // Outward normal for CCW is (dy, -dx)
    const n1x = (e1y / l1) * dir;
    const n1y = (-e1x / l1) * dir;

    const e2x = next.x - curr.x;
    const e2y = next.y - curr.y;
    const l2 = Math.hypot(e2x, e2y) || 1;
    const n2x = (e2y / l2) * dir;
    const n2y = (-e2x / l2) * dir;

    const bx = n1x + n2x;
    const by = n1y + n2y;
    const bLen = Math.hypot(bx, by);
    if (bLen < EPS) {
      out.push({ x: curr.x + n1x * delta, y: curr.y + n1y * delta });
      continue;
    }
    const ubx = bx / bLen;
    const uby = by / bLen;
    const dot = ubx * n1x + uby * n1y;
    const miterScale = Math.abs(dot) > 0.25 ? 1 / dot : 4;
    out.push({
      x: curr.x + ubx * delta * Math.min(miterScale, 4),
      y: curr.y + uby * delta * Math.min(miterScale, 4),
    });
  }
  return out;
}

/** Generate points for a rounded rectangle polygon */
export function roundedRectPolygon(
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  segmentsPerCorner = 6
): Vec2[] {
  const r = Math.max(0, Math.min(radius, Math.abs(w) / 2, Math.abs(h) / 2));
  const x0 = Math.min(x, x + w);
  const y0 = Math.min(y, y + h);
  const x1 = Math.max(x, x + w);
  const y1 = Math.max(y, y + h);
  if (r <= EPS) {
    return [
      { x: x0, y: y0 },
      { x: x1, y: y0 },
      { x: x1, y: y1 },
      { x: x0, y: y1 },
    ];
  }
  const pts: Vec2[] = [];
  const corners = [
    { cx: x1 - r, cy: y0 + r, start: -Math.PI / 2, end: 0 },
    { cx: x1 - r, cy: y1 - r, start: 0, end: Math.PI / 2 },
    { cx: x0 + r, cy: y1 - r, start: Math.PI / 2, end: Math.PI },
    { cx: x0 + r, cy: y0 + r, start: Math.PI, end: (3 * Math.PI) / 2 },
  ];
  for (const c of corners) {
    for (let i = 0; i <= segmentsPerCorner; i++) {
      const a = c.start + ((c.end - c.start) * i) / segmentsPerCorner;
      pts.push({ x: c.cx + Math.cos(a) * r, y: c.cy + Math.sin(a) * r });
    }
  }
  return pts;
}

/** Generate points for a circle polygon */
export function circlePolygon(cx: number, cy: number, radius: number, segments = 24): Vec2[] {
  const pts: Vec2[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i * 2 * Math.PI) / segments;
    pts.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
  }
  return pts;
}

/** Snap route target to 45-degree octilinear path (returns 1 intermediate point if needed) */
export function route45Elbow(start: Vec2, end: Vec2, posture: "h-diag" | "diag-h" = "h-diag"): Vec2[] {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (adx < EPS || ady < EPS || Math.abs(adx - ady) < EPS) {
    return [start, end];
  }
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  if (posture === "h-diag") {
    if (adx > ady) {
      const elbow = { x: end.x - sx * ady, y: start.y };
      return [start, elbow, end];
    }
    const elbow = { x: start.x, y: end.y - sy * adx };
    return [start, elbow, end];
  }
  if (adx > ady) {
    const elbow = { x: start.x + sx * ady, y: end.y };
    return [start, elbow, end];
  }
  const elbow = { x: end.x, y: start.y + sy * adx };
  return [start, elbow, end];
}

/**
 * Checks whether a set of outline segments forms a closed loop within tolerance.
 */
export function checkOutlineClosed(
  segments: Array<{ start: Vec2; end: Vec2 }>,
  toleranceMm = 0.05
): { closed: boolean; loops: Vec2[][]; openEndpoints: Vec2[] } {
  if (segments.length === 0) return { closed: false, loops: [], openEndpoints: [] };
  const used = new Array<boolean>(segments.length).fill(false);
  const loops: Vec2[][] = [];
  const openEndpoints: Vec2[] = [];

  for (let i = 0; i < segments.length; i++) {
    if (used[i]) continue;
    used[i] = true;
    const loop: Vec2[] = [{ ...segments[i]!.start }, { ...segments[i]!.end }];
    let extended = true;
    while (extended) {
      extended = false;
      const tail = loop[loop.length - 1]!;
      for (let j = 0; j < segments.length; j++) {
        if (used[j]) continue;
        const s = segments[j]!;
        if (dist(tail, s.start) <= toleranceMm) {
          used[j] = true;
          loop.push({ ...s.end });
          extended = true;
          break;
        }
        if (dist(tail, s.end) <= toleranceMm) {
          used[j] = true;
          loop.push({ ...s.start });
          extended = true;
          break;
        }
      }
    }
    const first = loop[0]!;
    const last = loop[loop.length - 1]!;
    if (loop.length >= 3 && dist(first, last) <= toleranceMm) {
      loop.pop();
      loops.push(loop);
    } else {
      openEndpoints.push(first, last);
    }
  }
  return {
    closed: loops.length > 0 && openEndpoints.length === 0,
    loops,
    openEndpoints,
  };
}
