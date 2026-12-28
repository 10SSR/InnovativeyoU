import type { DesignSpec } from "../spec-schema";
import { buildAssemblyMetadata } from "./plans";
import type { AssemblyGroup, ExplodeOffsetResult, PartAssemblyMeta } from "./types";

export interface ExplodableItem {
  id: string;
  basePos: [number, number, number];
  size: [number, number, number];
}

export function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Computes deterministic, assembly-scaled, collision-aware exploded positions at `percent` (0..100).
 * - Pass 0: At 0%, every offset is strictly [0, 0, 0] (0.000 mm error).
 * - Pass 1: Coherent family rules (hull/body/turret/track units stay together!).
 * - Pass 2: `follow-parent` alignment (props above paired motor; tank barrel forward of lifted turret).
 * - Pass 3: Min-gap solver for independent stacked electronics parts so nothing hides inside another.
 * - Pass 4: MANDATORY FLOOR RULE — lifts the entire exploded assembly if any part's bounding box
 *   drops below y = 0, so ZERO parts (and ZERO leader lines) ever pierce the ground grid!
 */
export function computeExplosionPlan(
  spec: DesignSpec,
  items: ExplodableItem[],
  percent: number,
  options: {
    activeGroups?: AssemblyGroup[] | "all";
    metadata?: Map<string, PartAssemblyMeta>;
    minGapMm?: number;
  } = {}
): {
  results: Map<string, ExplodeOffsetResult>;
  metadata: Map<string, PartAssemblyMeta>;
  floorLiftMm: number;
} {
  const metadata = options.metadata ?? buildAssemblyMetadata(spec);
  const t = smoothstep01(percent / 100);
  const activeSet =
    options.activeGroups && options.activeGroups !== "all"
      ? new Set(options.activeGroups)
      : null;

  const itemById = new Map<string, ExplodableItem>();
  let cx = 0;
  let cy = 0;
  let cz = 0;
  for (const it of items) {
    itemById.set(it.id, it);
    cx += it.basePos[0];
    cy += it.basePos[1];
    cz += it.basePos[2];
  }
  const n = Math.max(1, items.length);
  const center: [number, number, number] = [cx / n, cy / n, cz / n];

  const results = new Map<string, ExplodeOffsetResult>();

  const getMeta = (id: string): PartAssemblyMeta => {
    const direct = metadata.get(id);
    if (direct) return direct;
    // Mirrored freeform instance IDs look like `${shape.id}_L` / `${shape.id}_R` or `${shape.id}_0`
    const stripped = id.replace(/_(L|R|\d+)$/, "");
    const found = metadata.get(stripped);
    if (found) return found;
    return {
      id,
      label: id,
      shortLabel: id.slice(0, 14),
      libraryKey: "generic",
      group: "body",
      layer: "body",
      isFreeformShape: false,
      explode: { kind: "lift", axis: "y", direction: 1, order: 1, gap: 45 },
    };
  };

  // Pass 1: base rule offsets (non-follow-parent)
  for (const it of items) {
    const m = getMeta(it.id);
    const isActive = !activeSet || activeSet.has(m.group);
    if (t === 0 || !isActive || m.explode.kind === "fixed") {
      results.set(it.id, {
        id: it.id,
        offset: [0, 0, 0],
        basePos: [...it.basePos],
        targetPos: [...it.basePos],
        group: m.group,
        layer: m.layer,
        ruleKind: m.explode.kind,
      });
      continue;
    }

    const r = m.explode;
    let ox = 0;
    let oy = 0;
    let oz = 0;

    if (r.kind === "radial-along-arm") {
      const dx = it.basePos[0] - center[0];
      const dz = it.basePos[2] - center[2];
      const len = Math.hypot(dx, dz) || 1;
      ox = (dx / len) * r.gap * t;
      oz = (dz / len) * r.gap * t;
      oy = Math.min(14, r.gap * 0.2) * t;
    } else if (r.kind === "lateral") {
      const side =
        r.axis === "z"
          ? it.basePos[2] >= center[2] ? 1 : -1
          : it.basePos[0] >= center[0] ? 1 : -1;
      if (r.axis === "z") oz = side * r.gap * t;
      else ox = side * r.gap * t;
    } else if (r.kind === "stack" || r.kind === "lift" || r.kind === "retract" || r.kind === "generic") {
      const dist = r.gap * r.direction * t;
      if (r.axis === "x") ox = dist;
      else if (r.axis === "y") oy = dist;
      else oz = dist;
    }

    results.set(it.id, {
      id: it.id,
      offset: [ox, oy, oz],
      basePos: [...it.basePos],
      targetPos: [it.basePos[0] + ox, it.basePos[1] + oy, it.basePos[2] + oz],
      group: m.group,
      layer: m.layer,
      ruleKind: r.kind,
    });
  }

  // Pass 2: follow-parent offsets (e.g. props above paired motor, tank barrel in front of lifted turret)
  for (const it of items) {
    const m = getMeta(it.id);
    if (m.explode.kind !== "follow-parent") continue;
    const isActive = !activeSet || activeSet.has(m.group);
    if (t === 0 || !isActive) continue;

    let parentRes = m.explode.parentId ? results.get(m.explode.parentId) : undefined;
    if (!parentRes && m.explode.parentId) {
      // Handle stripped instance IDs (e.g. parentId = "turret_shell" vs "casemate_shell")
      if (m.explode.parentId === "turret_shell") {
        parentRes = results.get("casemate_shell");
      }
    }
    const px = parentRes ? parentRes.offset[0] : 0;
    const py = parentRes ? parentRes.offset[1] : 0;
    const pz = parentRes ? parentRes.offset[2] : 0;

    let ox = px;
    let oy = py;
    let oz = pz;
    const step = m.explode.gap * m.explode.direction * t;
    if (m.explode.axis === "y") oy += step;
    else if (m.explode.axis === "x") ox += step;
    else oz += step;

    results.set(it.id, {
      id: it.id,
      offset: [ox, oy, oz],
      basePos: [...it.basePos],
      targetPos: [it.basePos[0] + ox, it.basePos[1] + oy, it.basePos[2] + oz],
      group: m.group,
      layer: m.layer,
      ruleKind: m.explode.kind,
    });
  }

  // Pass 3: min-gap solver for independent stacked parts so electronics don't hide inside each other
  if (t > 0.15 && items.length <= 64) {
    const minGap = options.minGapMm ?? 8;
    const entries = items
      .map((it) => ({ it, res: results.get(it.id)!, meta: getMeta(it.id) }))
      .filter(
        (e) =>
          !e.meta.isFreeformShape &&
          e.meta.explode.kind === "stack" &&
          e.meta.explode.axis === "y"
      );

    entries.sort((a, b) => a.res.targetPos[1] - b.res.targetPos[1]);
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const a = entries[i]!;
          const b = entries[j]!;
          const dx = Math.abs(a.res.targetPos[0] - b.res.targetPos[0]);
          const dz = Math.abs(a.res.targetPos[2] - b.res.targetPos[2]);
          const ox = (a.it.size[0] + b.it.size[0]) / 2 + minGap - dx;
          const oz = (a.it.size[2] + b.it.size[2]) / 2 + minGap - dz;
          if (ox > 0 && oz > 0) {
            const reqY = (a.it.size[1] + b.it.size[1]) / 2 + minGap;
            const dy = b.res.targetPos[1] - a.res.targetPos[1];
            if (dy < reqY) {
              const push = (reqY - dy) * t;
              b.res.offset[1] += push;
              b.res.targetPos[1] = b.res.basePos[1] + b.res.offset[1];
            }
          }
        }
      }
    }
  }

  // Pass 4: MANDATORY FLOOR RULE — nothing may drop below the y = 0 ground grid!
  let floorLiftMm = 0;
  if (t > 0 && items.length > 0) {
    let lowestY = Infinity;
    for (const it of items) {
      const res = results.get(it.id);
      if (!res) continue;
      // Estimate bottom using vertical half-extent (conservative for rotated parts too)
      const bottomY = res.targetPos[1] - Math.min(it.size[1], Math.max(it.size[0], it.size[1], it.size[2])) / 2;
      if (bottomY < lowestY) lowestY = bottomY;
    }
    if (lowestY < 4) {
      floorLiftMm = 4 - lowestY;
      for (const res of results.values()) {
        res.basePos = [res.basePos[0], res.basePos[1] + floorLiftMm, res.basePos[2]];
        res.targetPos = [res.targetPos[0], res.targetPos[1] + floorLiftMm, res.targetPos[2]];
      }
    }
  }

  return { results, metadata, floorLiftMm };
}
