/**
 * Schematic netlist generator, ERC checker, annotator, BOM exporter,
 * incremental Update PCB from Schematic, and ratsnest (MST airwire) builder.
 */

import { getFootprintDef, instantiateFootprint } from "./footprints";
import { padWorldPos } from "./gerber-writer";
import { dist, pointToSegmentDistance, rotatePoint, type Vec2 } from "./geometry";
import { getSymbolDef } from "./symbols";
import type {
  ErcIssue,
  PcbBoard,
  PcbFootprint,
  SchematicSheet,
  SchSymbol,
  SymbolPinDef,
} from "./types";

const CONNECT_TOL_MM = 0.5;

class UnionFind {
  private p = new Map<string, string>();
  add(k: string) {
    if (!this.p.has(k)) this.p.set(k, k);
  }
  find(k: string): string {
    const initial = this.p.get(k);
    if (initial === undefined) {
      this.p.set(k, k);
      return k;
    }
    let r: string = initial;
    while (r !== this.p.get(r)) {
      const parentVal: string = this.p.get(r) ?? r;
      const gp: string = this.p.get(parentVal) ?? parentVal;
      this.p.set(r, gp);
      r = gp;
    }
    return r;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra !== rb) this.p.set(ra, rb);
  }
  groups(): Map<string, string[]> {
    const out = new Map<string, string[]>();
    for (const k of this.p.keys()) {
      const r = this.find(k);
      const arr = out.get(r) ?? [];
      arr.push(k);
      out.set(r, arr);
    }
    return out;
  }
}

export function getSchPinWorldPos(sym: SchSymbol, pin: SymbolPinDef): Vec2 {
  const lx = sym.mirrorX ? -pin.x : pin.x;
  const r = rotatePoint({ x: lx, y: pin.y }, sym.rotation);
  return { x: sym.x + r.x, y: sym.y + r.y };
}

export interface SchematicNet {
  name: string;
  pins: Array<{ symId: string; ref: string; pinNumber: string; x: number; y: number; electrical: string }>;
}

export interface SchematicNetlistResult {
  nets: SchematicNet[];
  pinToNet: Map<string, string>; // `${symId}:${pinNumber}` -> netName
  netByRefPin: Map<string, Record<string, string>>; // ref -> { pinNum: netName }
}

export function buildSchematicNetlist(sheet: SchematicSheet): SchematicNetlistResult {
  const uf = new UnionFind();
  const points: Array<{ key: string; x: number; y: number; label?: string; power?: string; sym?: SchSymbol; pin?: SymbolPinDef }> = [];

  for (const sym of sheet.symbols) {
    const def = getSymbolDef(sym.symbolKey);
    if (!def) continue;
    for (const pin of def.pins) {
      const pos = getSchPinWorldPos(sym, pin);
      const key = `pin:${sym.id}:${pin.number}`;
      uf.add(key);
      points.push({ key, x: pos.x, y: pos.y, sym, pin, power: def.isPower ? sym.value || def.defaultValue : undefined });
    }
  }

  for (const l of sheet.labels) {
    const key = `lbl:${l.id}`;
    uf.add(key);
    points.push({ key, x: l.x, y: l.y, label: l.name.trim() });
  }

  for (const p of sheet.powerPorts) {
    const key = `pwr:${p.id}`;
    uf.add(key);
    points.push({ key, x: p.x, y: p.y, power: p.net.trim() });
  }

  // Register wire endpoints & connect collinearly touching points
  for (let wi = 0; wi < sheet.wires.length; wi++) {
    const w = sheet.wires[wi]!;
    for (let pi = 0; pi < w.points.length; pi++) {
      const key = `w:${wi}:${pi}`;
      uf.add(key);
      if (pi > 0) uf.union(`w:${wi}:${pi - 1}`, key);
    }
  }

  // Connect points touching each other (pins, labels, power ports)
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (dist(points[i]!, points[j]!) <= CONNECT_TOL_MM) {
        uf.union(points[i]!.key, points[j]!.key);
      }
    }
  }

  // Connect points lying on wire segments
  for (let wi = 0; wi < sheet.wires.length; wi++) {
    const w = sheet.wires[wi]!;
    for (let si = 0; si < w.points.length - 1; si++) {
      const a = w.points[si]!;
      const b = w.points[si + 1]!;
      for (const pt of points) {
        if (pointToSegmentDistance(pt, a, b) <= CONNECT_TOL_MM) {
          uf.union(`w:${wi}:${si}`, pt.key);
        }
      }
      // Wire-to-wire endpoint junctions
      for (let wj = wi + 1; wj < sheet.wires.length; wj++) {
        const w2 = sheet.wires[wj]!;
        for (let pj = 0; pj < w2.points.length; pj++) {
          if (pointToSegmentDistance(w2.points[pj]!, a, b) <= CONNECT_TOL_MM) {
            uf.union(`w:${wi}:${si}`, `w:${wj}:${pj}`);
          }
        }
      }
    }
  }

  // Same label or same power port name merges across the sheet
  const byName = new Map<string, string>();
  for (const pt of points) {
    const nm = pt.power || pt.label;
    if (!nm) continue;
    const prev = byName.get(nm);
    if (prev) uf.union(prev, pt.key);
    else byName.set(nm, pt.key);
  }

  const pointByKey = new Map(points.map((p) => [p.key, p]));
  const nets: SchematicNet[] = [];
  const pinToNet = new Map<string, string>();
  const netByRefPin = new Map<string, Record<string, string>>();
  let autoIdx = 1;

  for (const members of uf.groups().values()) {
    const pins: SchematicNet["pins"] = [];
    let named: string | undefined;
    for (const m of members) {
      const pt = pointByKey.get(m);
      if (!pt) continue;
      if (pt.power) named = pt.power;
      else if (pt.label && !named) named = pt.label;
      if (pt.sym && pt.pin) {
        const def = getSymbolDef(pt.sym.symbolKey);
        if (!def?.isPower) {
          pins.push({
            symId: pt.sym.id,
            ref: pt.sym.ref,
            pinNumber: pt.pin.number,
            x: pt.x,
            y: pt.y,
            electrical: pt.pin.electrical,
          });
        }
      }
    }
    if (pins.length === 0) continue;
    const netName = named || `Net-(${pins[0]!.ref}-Pad${pins[0]!.pinNumber})`;
    const finalName = netName || `N$${autoIdx++}`;
    nets.push({ name: finalName, pins });
    for (const p of pins) {
      pinToNet.set(`${p.symId}:${p.pinNumber}`, finalName);
      const map = netByRefPin.get(p.ref) ?? {};
      map[p.pinNumber] = finalName;
      netByRefPin.set(p.ref, map);
    }
  }

  return { nets, pinToNet, netByRefPin };
}

/** Auto-annotate schematic references (R1, R2, C1, J1, D1, ...) */
export function annotateSchematic(sheet: SchematicSheet): SchematicSheet {
  const counters = new Map<string, number>();
  const sorted = sheet.symbols.slice().sort((a, b) => a.y - b.y || a.x - b.x);
  const newRefById = new Map<string, string>();

  for (const sym of sorted) {
    const def = getSymbolDef(sym.symbolKey);
    if (!def) continue;
    if (def.isPower) {
      const n = (counters.get("#PWR") ?? 0) + 1;
      counters.set("#PWR", n);
      newRefById.set(sym.id, `#PWR${String(n).padStart(2, "0")}`);
      continue;
    }
    const prefix = def.refPrefix || "U";
    const n = (counters.get(prefix) ?? 0) + 1;
    counters.set(prefix, n);
    newRefById.set(sym.id, `${prefix}${n}`);
  }

  return {
    ...sheet,
    symbols: sheet.symbols.map((s) => ({ ...s, ref: newRefById.get(s.id) ?? s.ref })),
  };
}

/** Electrical Rules Check (ERC) */
export function runErc(sheet: SchematicSheet): ErcIssue[] {
  const issues: ErcIssue[] = [];
  const netlist = buildSchematicNetlist(sheet);

  // Duplicate references
  const refs = new Map<string, SchSymbol[]>();
  for (const sym of sheet.symbols) {
    const def = getSymbolDef(sym.symbolKey);
    if (def?.isPower) continue;
    const arr = refs.get(sym.ref) ?? [];
    arr.push(sym);
    refs.set(sym.ref, arr);
  }
  for (const [ref, list] of refs.entries()) {
    if (ref.endsWith("?")) {
      for (const s of list) {
        issues.push({
          id: `erc-annot-${s.id}`,
          severity: "error",
          rule: "unannotated",
          message: `Symbol ${ref} is not annotated. Run Annotate Schematic.`,
          x: s.x,
          y: s.y,
          objects: [ref],
        });
      }
    } else if (list.length > 1) {
      issues.push({
        id: `erc-dup-${ref}`,
        severity: "error",
        rule: "duplicate_ref",
        message: `Duplicate reference ${ref} used ${list.length} times.`,
        x: list[0]!.x,
        y: list[0]!.y,
        objects: list.map((s) => s.ref),
      });
    }
  }

  // Missing values & unconnected pins
  for (const sym of sheet.symbols) {
    const def = getSymbolDef(sym.symbolKey);
    if (!def || def.isPower) continue;
    if (!sym.value?.trim()) {
      issues.push({
        id: `erc-val-${sym.id}`,
        severity: "warning",
        rule: "missing_value",
        message: `Symbol ${sym.ref} has no value assigned.`,
        x: sym.x,
        y: sym.y,
        objects: [sym.ref],
      });
    }
    for (const pin of def.pins) {
      const pos = getSchPinWorldPos(sym, pin);
      const hasNc = sheet.noConnects.some((nc) => dist(nc, pos) <= CONNECT_TOL_MM);
      if (hasNc) continue;
      const netName = netlist.pinToNet.get(`${sym.id}:${pin.number}`);
      const net = netlist.nets.find((n) => n.name === netName);
      if (!net || net.pins.length < 2) {
        // Check if tied to a power port or label
        const hasPwr = sheet.powerPorts.some((p) => dist(p, pos) <= CONNECT_TOL_MM);
        const hasLbl = sheet.labels.some((l) => dist(l, pos) <= CONNECT_TOL_MM);
        if (!hasPwr && !hasLbl) {
          issues.push({
            id: `erc-unconn-${sym.id}-${pin.number}`,
            severity: "warning",
            rule: "unconnected_pin",
            message: `Unconnected pin ${sym.ref}.${pin.name} (${pin.number}).`,
            x: pos.x,
            y: pos.y,
            objects: [`${sym.ref}.${pin.number}`],
          });
        }
      }
    }
  }

  // Output-to-output conflict
  for (const net of netlist.nets) {
    const outputs = net.pins.filter((p) => p.electrical === "output");
    if (outputs.length > 1) {
      issues.push({
        id: `erc-out-${net.name}`,
        severity: "error",
        rule: "output_conflict",
        message: `Multiple output pins connected on net ${net.name}: ${outputs.map((o) => `${o.ref}.${o.pinNumber}`).join(", ")}.`,
        x: outputs[0]!.x,
        y: outputs[0]!.y,
        objects: outputs.map((o) => `${o.ref}.${o.pinNumber}`),
      });
    }
  }

  return issues;
}

export interface BomRow {
  references: string[];
  value: string;
  footprint: string;
  qty: number;
}

export function buildSchematicBom(sheet: SchematicSheet): BomRow[] {
  const map = new Map<string, BomRow>();
  for (const s of sheet.symbols) {
    const def = getSymbolDef(s.symbolKey);
    if (def?.isPower) continue;
    const key = `${s.value}|${s.footprint}`;
    const row = map.get(key) ?? { references: [], value: s.value, footprint: s.footprint, qty: 0 };
    row.references.push(s.ref);
    row.qty += 1;
    map.set(key, row);
  }
  return Array.from(map.values());
}

/** Incremental Update PCB from Schematic (preserves existing footprint placement) */
export function updatePcbFromSchematic(
  sheet: SchematicSheet,
  board: PcbBoard
): { board: PcbBoard; added: string[]; updated: string[]; warnings: string[] } {
  const netlist = buildSchematicNetlist(sheet);
  const existingByRef = new Map<string, PcbFootprint>(board.footprints.map((fp) => [fp.ref, fp]));
  const nextFootprints: PcbFootprint[] = [];
  const added: string[] = [];
  const updated: string[] = [];
  const warnings: string[] = [];

  let placeX = 6;
  let placeY = 6;

  for (const sym of sheet.symbols) {
    const def = getSymbolDef(sym.symbolKey);
    if (!def || def.isPower) continue;
    const fpKey = sym.footprint || def.defaultFootprint;
    const fpDef = getFootprintDef(fpKey);
    if (!fpDef) {
      warnings.push(`Footprint "${fpKey}" not found for ${sym.ref}.`);
      continue;
    }
    const netMap = netlist.netByRefPin.get(sym.ref) ?? {};
    const existing = existingByRef.get(sym.ref);
    if (existing && existing.footprintKey === fpDef.key) {
      nextFootprints.push({
        ...existing,
        value: sym.value,
        pads: existing.pads.map((p) => ({ ...p, net: netMap[p.number] ?? "" })),
      });
      updated.push(sym.ref);
    } else {
      const fp = instantiateFootprint(
        fpDef,
        sym.ref,
        sym.value,
        existing ? existing.x : placeX,
        existing ? existing.y : placeY,
        netMap
      );
      if (existing) {
        fp.rotation = existing.rotation;
        fp.side = existing.side;
      } else {
        placeX += 10;
        if (placeX > 40) {
          placeX = 6;
          placeY += 10;
        }
      }
      nextFootprints.push(fp);
      added.push(sym.ref);
    }
  }

  return {
    board: { ...board, footprints: nextFootprints },
    added,
    updated,
    warnings,
  };
}

export interface RatsnestAirwire {
  net: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Computes minimum-spanning-tree airwires (ratsnest) for unrouted nets */
export function buildRatsnest(board: PcbBoard): RatsnestAirwire[] {
  const padsByNet = new Map<string, Array<{ x: number; y: number }>>();
  for (const fp of board.footprints) {
    for (const pad of fp.pads) {
      if (!pad.net) continue;
      const pos = padWorldPos(fp, pad);
      const arr = padsByNet.get(pad.net) ?? [];
      arr.push(pos);
      padsByNet.set(pad.net, arr);
    }
  }

  const airwires: RatsnestAirwire[] = [];
  for (const [net, nodes] of padsByNet.entries()) {
    if (nodes.length < 2) continue;

    // Union connected pads via tracks/vias/zones on the same net
    const uf = new UnionFind();
    nodes.forEach((_, idx) => uf.add(String(idx)));

    const sameNetTracks = board.tracks.filter((t) => t.net === net);
    const sameNetVias = board.vias.filter((v) => v.net === net);

    // Build connectivity graph of pads, track endpoints, vias
    const snap = 0.25;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        if (dist(nodes[i]!, nodes[j]!) <= snap) uf.union(String(i), String(j));
      }
    }

    // Track graph nodes
    const tNodes: Array<{ x: number; y: number; key: string }> = [];
    sameNetTracks.forEach((t, ti) => {
      const k1 = `ta:${ti}`;
      const k2 = `tb:${ti}`;
      uf.add(k1);
      uf.add(k2);
      uf.union(k1, k2);
      tNodes.push({ x: t.x1, y: t.y1, key: k1 }, { x: t.x2, y: t.y2, key: k2 });
    });
    sameNetVias.forEach((v, vi) => {
      const kv = `v:${vi}`;
      uf.add(kv);
      tNodes.push({ x: v.x, y: v.y, key: kv });
    });
    for (let i = 0; i < tNodes.length; i++) {
      for (let j = i + 1; j < tNodes.length; j++) {
        if (dist(tNodes[i]!, tNodes[j]!) <= snap) uf.union(tNodes[i]!.key, tNodes[j]!.key);
      }
      for (let pi = 0; pi < nodes.length; pi++) {
        if (dist(tNodes[i]!, nodes[pi]!) <= snap) uf.union(tNodes[i]!.key, String(pi));
      }
    }
    // Check if pad is on a track segment
    for (const t of sameNetTracks) {
      const k1 = `ta:${sameNetTracks.indexOf(t)}`;
      for (let pi = 0; pi < nodes.length; pi++) {
        if (pointToSegmentDistance(nodes[pi]!, { x: t.x1, y: t.y1 }, { x: t.x2, y: t.y2 }) <= Math.max(snap, t.width / 2)) {
          uf.union(k1, String(pi));
        }
      }
    }

    // Cluster remaining unconnected pad components with Prim's MST
    const compMap = new Map<string, Array<{ x: number; y: number }>>();
    for (let pi = 0; pi < nodes.length; pi++) {
      const root = uf.find(String(pi));
      const arr = compMap.get(root) ?? [];
      arr.push(nodes[pi]!);
      compMap.set(root, arr);
    }
    const comps = Array.from(compMap.values());
    if (comps.length <= 1) continue;

    const visited = new Set<number>([0]);
    while (visited.size < comps.length) {
      let bestDist = Infinity;
      let bestPair: { a: Vec2; b: Vec2; idx: number } | null = null;
      for (const vi of visited) {
        for (let ci = 0; ci < comps.length; ci++) {
          if (visited.has(ci)) continue;
          for (const a of comps[vi]!) {
            for (const b of comps[ci]!) {
              const d = dist(a, b);
              if (d < bestDist) {
                bestDist = d;
                bestPair = { a, b, idx: ci };
              }
            }
          }
        }
      }
      if (!bestPair) break;
      visited.add(bestPair.idx);
      airwires.push({ net, x1: bestPair.a.x, y1: bestPair.a.y, x2: bestPair.b.x, y2: bestPair.b.y });
    }
  }

  return airwires;
}
