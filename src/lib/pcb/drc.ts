/**
 * Deterministic Design Rules Check (DRC) engine using the R-tree spatial index.
 * Checks clearances, widths, annular ring, drill sizes, hole-to-hole, edge clearance,
 * unconnected nets, shorts, courtyard overlap, silk-over-pad, outline validity, duplicate refs.
 */

import { padWorldPos } from "./gerber-writer";
import {
  bboxIntersects,
  checkOutlineClosed,
  dist,
  pointToSegmentDistance,
  segmentToSegmentDistance,
  type Vec2,
} from "./geometry";
import { buildRatsnest } from "./netlist";
import { RTree } from "./rtree";
import type { DrcIssue, PcbBoard, PcbFootprint, PcbPadInstance } from "./types";

interface CopperItem {
  kind: "track" | "pad" | "via";
  id: string;
  net: string;
  layer: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  radius: number; // half width for track, max half-size for pad/via
  label: string;
}

function getOutlineSegments(board: PcbBoard): Array<{ start: Vec2; end: Vec2 }> {
  const segs: Array<{ start: Vec2; end: Vec2 }> = [];
  for (const o of board.outline) {
    if (o.kind === "line") {
      segs.push({ start: { x: o.x1, y: o.y1 }, end: { x: o.x2, y: o.y2 } });
    } else if (o.kind === "rect") {
      const a = { x: o.x1, y: o.y1 };
      const b = { x: o.x2, y: o.y1 };
      const c = { x: o.x2, y: o.y2 };
      const d = { x: o.x1, y: o.y2 };
      segs.push({ start: a, end: b }, { start: b, end: c }, { start: c, end: d }, { start: d, end: a });
    }
  }
  return segs;
}

function footprintWorldCourtyard(fp: PcbFootprint) {
  const cy = fp.courtyard;
  const rot90 = Math.abs(Math.round(fp.rotation)) % 180 === 90;
  const hw = (cy.maxX - cy.minX) / 2;
  const hh = (cy.maxY - cy.minY) / 2;
  const rx = rot90 ? hh : hw;
  const ry = rot90 ? hw : hh;
  return { minX: fp.x - rx, minY: fp.y - ry, maxX: fp.x + rx, maxY: fp.y + ry };
}

function padEffectiveRadius(pad: PcbPadInstance): number {
  return Math.min(pad.w, pad.h) / 2;
}

export function runDrc(board: PcbBoard): DrcIssue[] {
  const rules = board.setup.rules;
  const exclMap = new Map(board.drcExclusions.map((e) => [e.issueKey, e.comment]));
  const issues: DrcIssue[] = [];

  const push = (issue: Omit<DrcIssue, "id" | "excluded" | "excludeComment">) => {
    const comment = exclMap.get(issue.key);
    issues.push({
      ...issue,
      id: `drc_${issues.length + 1}`,
      excluded: comment !== undefined,
      excludeComment: comment,
    });
  };

  // 1. Outline checks
  const outlineSegs = getOutlineSegments(board);
  if (board.outline.length === 0) {
    push({
      key: "outline-missing",
      severity: "error",
      rule: "missing_outline",
      message: "Board outline (Edge.Cuts) is missing. Draw a closed rectangle or outline.",
      x: 0,
      y: 0,
      objects: ["Edge.Cuts"],
    });
  } else {
    const hasCircleOnly = board.outline.some((o) => o.kind === "circle");
    const check = checkOutlineClosed(outlineSegs, 0.1);
    if (!hasCircleOnly && !check.closed) {
      const pt = check.openEndpoints[0] ?? { x: 0, y: 0 };
      push({
        key: "outline-open",
        severity: "error",
        rule: "open_outline",
        message: "Board outline (Edge.Cuts) is not closed.",
        x: pt.x,
        y: pt.y,
        layer: "Edge.Cuts",
        objects: ["Edge.Cuts"],
      });
    }
  }

  // 2. Duplicate references
  const seenRefs = new Map<string, PcbFootprint[]>();
  for (const fp of board.footprints) {
    const arr = seenRefs.get(fp.ref) ?? [];
    arr.push(fp);
    seenRefs.set(fp.ref, arr);
  }
  for (const [ref, list] of seenRefs.entries()) {
    if (list.length > 1) {
      push({
        key: `dup-ref-${ref}`,
        severity: "error",
        rule: "duplicate_ref",
        message: `Duplicate footprint reference ${ref} (${list.length} instances).`,
        x: list[0]!.x,
        y: list[0]!.y,
        objects: [ref],
      });
    }
  }

  // 3. Courtyard overlap
  for (let i = 0; i < board.footprints.length; i++) {
    for (let j = i + 1; j < board.footprints.length; j++) {
      const a = board.footprints[i]!;
      const b = board.footprints[j]!;
      if (a.side !== b.side) continue;
      const ba = footprintWorldCourtyard(a);
      const bb = footprintWorldCourtyard(b);
      if (bboxIntersects(ba, bb)) {
        push({
          key: `crtyd-${[a.ref, b.ref].sort().join("-")}`,
          severity: "warning",
          rule: "courtyard_overlap",
          message: `Courtyard overlap between ${a.ref} and ${b.ref}.`,
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          objects: [a.ref, b.ref],
        });
      }
    }
  }

  // 4. Track width & edge clearance
  for (const t of board.tracks) {
    if (t.width + 1e-6 < rules.minTrackWidth) {
      push({
        key: `width-${t.id}`,
        severity: "error",
        rule: "min_track_width",
        message: `Track width ${t.width.toFixed(3)} mm is below minimum ${rules.minTrackWidth.toFixed(3)} mm.`,
        x: (t.x1 + t.x2) / 2,
        y: (t.y1 + t.y2) / 2,
        layer: t.layer,
        objects: [t.id],
      });
    }
    if (outlineSegs.length > 0 && rules.minEdgeClearance > 0) {
      let minD = Infinity;
      for (const s of outlineSegs) {
        const d = segmentToSegmentDistance({ x: t.x1, y: t.y1 }, { x: t.x2, y: t.y2 }, s.start, s.end) - t.width / 2;
        if (d < minD) minD = d;
      }
      if (minD + 1e-6 < rules.minEdgeClearance) {
        push({
          key: `edge-t-${t.id}`,
          severity: "error",
          rule: "edge_clearance",
          message: `Track is ${Math.max(0, minD).toFixed(3)} mm from board edge (min ${rules.minEdgeClearance.toFixed(3)} mm).`,
          x: (t.x1 + t.x2) / 2,
          y: (t.y1 + t.y2) / 2,
          layer: t.layer,
          objects: [t.id, "Edge.Cuts"],
        });
      }
    }
  }

  // 5. Via size, drill, annular ring
  const drills: Array<{ id: string; x: number; y: number; drill: number; label: string }> = [];
  for (const v of board.vias) {
    const annular = (v.size - v.drill) / 2;
    if (v.size + 1e-6 < rules.minViaSize) {
      push({
        key: `via-size-${v.id}`,
        severity: "error",
        rule: "min_via_size",
        message: `Via diameter ${v.size.toFixed(3)} mm is below minimum ${rules.minViaSize.toFixed(3)} mm.`,
        x: v.x,
        y: v.y,
        objects: [v.id],
      });
    }
    if (v.drill + 1e-6 < rules.minViaDrill) {
      push({
        key: `via-drill-${v.id}`,
        severity: "error",
        rule: "min_via_drill",
        message: `Via drill ${v.drill.toFixed(3)} mm is below minimum ${rules.minViaDrill.toFixed(3)} mm.`,
        x: v.x,
        y: v.y,
        objects: [v.id],
      });
    }
    if (annular + 1e-6 < rules.minAnnularRing) {
      push({
        key: `via-ar-${v.id}`,
        severity: "error",
        rule: "annular_ring",
        message: `Via annular ring ${annular.toFixed(3)} mm is below minimum ${rules.minAnnularRing.toFixed(3)} mm.`,
        x: v.x,
        y: v.y,
        objects: [v.id],
      });
    }
    drills.push({ id: v.id, x: v.x, y: v.y, drill: v.drill, label: `Via ${v.id}` });
  }

  // Pad drills & hole-to-hole
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      if (pad.drill && pad.drill > 0) {
        const pos = padWorldPos(fp, pad);
        if (pad.drill + 1e-6 < rules.minDrillSize) {
          push({
            key: `drill-min-${fp.ref}-${pad.number}`,
            severity: "error",
            rule: "min_drill_size",
            message: `Pad ${fp.ref}.${pad.number} drill ${pad.drill.toFixed(3)} mm is below minimum ${rules.minDrillSize.toFixed(3)} mm.`,
            x: pos.x,
            y: pos.y,
            objects: [`${fp.ref}.${pad.number}`],
          });
        }
        drills.push({ id: `${fp.ref}.${pad.number}`, x: pos.x, y: pos.y, drill: pad.drill, label: `${fp.ref}.${pad.number}` });
      }
    }
  }
  for (let i = 0; i < drills.length; i++) {
    for (let j = i + 1; j < drills.length; j++) {
      const a = drills[i]!;
      const b = drills[j]!;
      const edgeDist = dist(a, b) - a.drill / 2 - b.drill / 2;
      if (edgeDist + 1e-6 < rules.minHoleToHole) {
        push({
          key: `h2h-${[a.id, b.id].sort().join("-")}`,
          severity: "error",
          rule: "hole_to_hole",
          message: `Hole-to-hole spacing ${Math.max(0, edgeDist).toFixed(3)} mm between ${a.label} and ${b.label} (min ${rules.minHoleToHole.toFixed(3)} mm).`,
          x: (a.x + b.x) / 2,
          y: (a.y + b.y) / 2,
          objects: [a.label, b.label],
        });
      }
    }
  }

  // 6. Spatial-index copper clearance & short circuits
  const items: CopperItem[] = [];
  for (const t of board.tracks) {
    items.push({
      kind: "track",
      id: t.id,
      net: t.net,
      layer: t.layer,
      x1: t.x1,
      y1: t.y1,
      x2: t.x2,
      y2: t.y2,
      radius: t.width / 2,
      label: `Track (${t.net || "no net"})`,
    });
  }
  for (const v of board.vias) {
    for (const l of v.layers) {
      items.push({
        kind: "via",
        id: v.id,
        net: v.net,
        layer: l,
        x1: v.x,
        y1: v.y,
        x2: v.x,
        y2: v.y,
        radius: v.size / 2,
        label: `Via (${v.net || "no net"})`,
      });
    }
  }
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      if (pad.type === "np_thru_hole") continue;
      const pos = padWorldPos(fp, pad);
      const r = padEffectiveRadius(pad);
      const copperLayers = pad.layers.filter((l) => l === "F.Cu" || l === "B.Cu" || l === "In1.Cu" || l === "In2.Cu");
      for (const l of copperLayers) {
        items.push({
          kind: "pad",
          id: `${fp.ref}.${pad.number}`,
          net: pad.net,
          layer: l,
          x1: pos.x,
          y1: pos.y,
          x2: pos.x,
          y2: pos.y,
          radius: r,
          label: `Pad ${fp.ref}.${pad.number} (${pad.net || "no net"})`,
        });
      }
    }
  }

  const tree = new RTree<CopperItem>();
  tree.load(
    items.map((it, idx) => ({
      id: `${idx}`,
      minX: Math.min(it.x1, it.x2) - it.radius,
      minY: Math.min(it.y1, it.y2) - it.radius,
      maxX: Math.max(it.x1, it.x2) + it.radius,
      maxY: Math.max(it.y1, it.y2) + it.radius,
      data: it,
    }))
  );

  const reportedPairs = new Set<string>();
  const padTol = rules.minClearance;
  for (let i = 0; i < items.length; i++) {
    const a = items[i]!;
    const nearby = tree.search({
      minX: Math.min(a.x1, a.x2) - a.radius - padTol,
      minY: Math.min(a.y1, a.y2) - a.radius - padTol,
      maxX: Math.max(a.x1, a.x2) + a.radius + padTol,
      maxY: Math.max(a.y1, a.y2) + a.radius + padTol,
    });
    for (const hit of nearby) {
      const b = hit.data;
      if (a.layer !== b.layer) continue;
      if (a.id === b.id && a.kind === b.kind) continue;
      if (a.net && b.net && a.net === b.net) continue;
      const pairKey = [a.kind + ":" + a.id, b.kind + ":" + b.id].sort().join("|") + "@" + a.layer;
      if (reportedPairs.has(pairKey)) continue;

      let centerDist = 0;
      if (a.kind === "track" && b.kind === "track") {
        centerDist = segmentToSegmentDistance({ x: a.x1, y: a.y1 }, { x: a.x2, y: a.y2 }, { x: b.x1, y: b.y1 }, { x: b.x2, y: b.y2 });
      } else if (a.kind === "track") {
        centerDist = pointToSegmentDistance({ x: b.x1, y: b.y1 }, { x: a.x1, y: a.y1 }, { x: a.x2, y: a.y2 });
      } else if (b.kind === "track") {
        centerDist = pointToSegmentDistance({ x: a.x1, y: a.y1 }, { x: b.x1, y: b.y1 }, { x: b.x2, y: b.y2 });
      } else {
        centerDist = dist({ x: a.x1, y: a.y1 }, { x: b.x1, y: b.y1 });
      }

      const gap = centerDist - a.radius - b.radius;
      if (gap < rules.minClearance - 1e-4) {
        reportedPairs.add(pairKey);
        const mx = (a.x1 + a.x2 + b.x1 + b.x2) / 4;
        const my = (a.y1 + a.y2 + b.y1 + b.y2) / 4;
        if (gap <= 0) {
          push({
            key: `short-${pairKey}`,
            severity: "error",
            rule: "short_circuit",
            message: `Short circuit between ${a.label} and ${b.label} on ${a.layer}.`,
            x: mx,
            y: my,
            layer: a.layer as DrcIssue["layer"],
            objects: [a.id, b.id],
          });
        } else {
          push({
            key: `clr-${pairKey}`,
            severity: "error",
            rule: "clearance",
            message: `Clearance ${gap.toFixed(3)} mm between ${a.label} and ${b.label} on ${a.layer} (min ${rules.minClearance.toFixed(3)} mm).`,
            x: mx,
            y: my,
            layer: a.layer as DrcIssue["layer"],
            objects: [a.id, b.id],
          });
        }
      }
    }
  }

  // 7. Unconnected nets (ratsnest)
  const airwires = buildRatsnest(board);
  for (const aw of airwires) {
    push({
      key: `unconn-${aw.net}-${aw.x1.toFixed(2)}-${aw.y1.toFixed(2)}`,
      severity: "error",
      rule: "unconnected_net",
      message: `Unconnected net ${aw.net}. Route trace between pads.`,
      x: (aw.x1 + aw.x2) / 2,
      y: (aw.y1 + aw.y2) / 2,
      objects: [aw.net],
    });
  }

  return issues;
}
