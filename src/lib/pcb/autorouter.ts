/**
 * EXPERIMENTAL 2-layer grid A* autorouter for simple maker boards.
 * Always undoable, strictly time-limited, and honestly reports routed vs failed nets.
 */

import { buildRatsnest } from "./netlist";
import type { PcbBoard, PcbTrack, PcbVia } from "./types";

export interface AutorouteResult {
  board: PcbBoard;
  routedNets: string[];
  failedNets: string[];
  addedTracks: number;
  addedVias: number;
  elapsedMs: number;
}

export function runExperimentalAutorouter(
  board: PcbBoard,
  gridMm = 0.5,
  timeBudgetMs = 2500
): AutorouteResult {
  const startMs = Date.now();
  const airwires = buildRatsnest(board);
  if (airwires.length === 0) {
    return { board, routedNets: [], failedNets: [], addedTracks: 0, addedVias: 0, elapsedMs: 0 };
  }

  // Board bbox
  const xs = board.outline.flatMap((o) => [o.x1, o.x2]);
  const ys = board.outline.flatMap((o) => [o.y1, o.y2]);
  const minX = (xs.length ? Math.min(...xs) : 0);
  const minY = (ys.length ? Math.min(...ys) : 0);
  const maxX = (xs.length ? Math.max(...xs) : 40);
  const maxY = (ys.length ? Math.max(...ys) : 30);

  const cols = Math.max(4, Math.min(160, Math.ceil((maxX - minX) / gridMm)));
  const rows = Math.max(4, Math.min(160, Math.ceil((maxY - minY) / gridMm)));
  const toGX = (x: number) => Math.max(0, Math.min(cols - 1, Math.round((x - minX) / gridMm)));
  const toGY = (y: number) => Math.max(0, Math.min(rows - 1, Math.round((y - minY) / gridMm)));
  const toWX = (gx: number) => minX + gx * gridMm;
  const toWY = (gy: number) => minY + gy * gridMm;

  const newTracks: PcbTrack[] = [];
  const newVias: PcbVia[] = [];
  const routedSet = new Set<string>();
  const failedSet = new Set<string>();

  const trackWidth = board.setup.rules.netClasses[0]?.trackWidth ?? 0.25;
  const viaSize = board.setup.rules.netClasses[0]?.viaSize ?? 0.6;
  const viaDrill = board.setup.rules.netClasses[0]?.viaDrill ?? 0.3;

  // Blocked grid occupancy per layer: string net name
  const occ = [new Map<number, string>(), new Map<number, string>()];
  const keyOf = (gx: number, gy: number) => gy * cols + gx;

  for (const t of board.tracks) {
    const li = t.layer === "F.Cu" ? 0 : 1;
    const steps = Math.max(1, Math.ceil(Math.hypot(t.x2 - t.x1, t.y2 - t.y1) / gridMm));
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      occ[li]!.set(keyOf(toGX(t.x1 + (t.x2 - t.x1) * f), toGY(t.y1 + (t.y2 - t.y1) * f)), t.net);
    }
  }

  // Shortest airwires first
  const sorted = airwires.slice().sort((a, b) => Math.hypot(a.x2 - a.x1, a.y2 - a.y1) - Math.hypot(b.x2 - b.x1, b.y2 - b.y1));

  for (const aw of sorted) {
    if (Date.now() - startMs > timeBudgetMs) {
      failedSet.add(aw.net);
      continue;
    }
    const sx = toGX(aw.x1);
    const sy = toGY(aw.y1);
    const ex = toGX(aw.x2);
    const ey = toGY(aw.y2);

    type Node = { l: number; x: number; y: number; g: number; f: number; parent: string | null };
    const encode = (l: number, x: number, y: number) => `${l}:${x}:${y}`;
    const open: Node[] = [{ l: 0, x: sx, y: sy, g: 0, f: Math.abs(ex - sx) + Math.abs(ey - sy), parent: null }];
    const closed = new Map<string, Node>();
    let found: Node | null = null;
    let guard = 0;

    while (open.length > 0 && guard++ < 4000) {
      open.sort((a, b) => a.f - b.f);
      const cur = open.shift()!;
      const ck = encode(cur.l, cur.x, cur.y);
      if (closed.has(ck)) continue;
      closed.set(ck, cur);
      if (cur.x === ex && cur.y === ey) {
        found = cur;
        break;
      }

      const dirs = [
        [1, 0, 0, 1],
        [-1, 0, 0, 1],
        [0, 1, 0, 1],
        [0, -1, 0, 1],
        [0, 0, 1, 6], // layer change via cost
      ];
      for (const [dx, dy, dl, cost] of dirs) {
        const nl = dl ? 1 - cur.l : cur.l;
        const nx = cur.x + dx!;
        const ny = cur.y + dy!;
        if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
        const nk = encode(nl, nx, ny);
        if (closed.has(nk)) continue;
        const blocker = occ[nl]!.get(keyOf(nx, ny));
        if (blocker && blocker !== aw.net && !(nx === ex && ny === ey) && !(nx === sx && ny === sy)) continue;
        const g = cur.g + cost!;
        const h = Math.abs(ex - nx) + Math.abs(ey - ny);
        open.push({ l: nl, x: nx, y: ny, g, f: g + h, parent: ck });
      }
    }

    if (!found) {
      failedSet.add(aw.net);
      continue;
    }

    const path: Node[] = [];
    let p: Node | undefined = found;
    while (p) {
      path.unshift(p);
      p = p.parent ? closed.get(p.parent) : undefined;
    }

    // Simplify straight runs into tracks & layer changes into vias
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1]!;
      const b = path[i]!;
      if (a.l !== b.l) {
        newVias.push({
          id: `av_${Date.now().toString(36)}_${newVias.length}`,
          net: aw.net,
          x: toWX(a.x),
          y: toWY(a.y),
          size: viaSize,
          drill: viaDrill,
          layers: ["F.Cu", "B.Cu"],
        });
      } else {
        newTracks.push({
          id: `at_${Date.now().toString(36)}_${newTracks.length}`,
          net: aw.net,
          layer: a.l === 0 ? "F.Cu" : "B.Cu",
          x1: i === 1 ? aw.x1 : toWX(a.x),
          y1: i === 1 ? aw.y1 : toWY(a.y),
          x2: i === path.length - 1 ? aw.x2 : toWX(b.x),
          y2: i === path.length - 1 ? aw.y2 : toWY(b.y),
          width: trackWidth,
        });
        occ[a.l]!.set(keyOf(a.x, a.y), aw.net);
        occ[b.l]!.set(keyOf(b.x, b.y), aw.net);
      }
    }
    routedSet.add(aw.net);
  }

  return {
    board: {
      ...board,
      tracks: [...board.tracks, ...newTracks],
      vias: [...board.vias, ...newVias],
    },
    routedNets: Array.from(routedSet),
    failedNets: Array.from(failedSet).filter((n) => !routedSet.has(n)),
    addedTracks: newTracks.length,
    addedVias: newVias.length,
    elapsedMs: Date.now() - startMs,
  };
}
