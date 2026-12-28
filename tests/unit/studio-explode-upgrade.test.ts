import { describe, expect, it } from "vitest";
import { buildBriefFromIdea } from "@/lib/studio/brief";
import { buildSpecFromVariant } from "@/lib/studio/variants";
import {
  buildAssemblyMetadata,
  computeExplosionPlan,
  countLabelOverlaps,
  layoutDeclutteredLabels,
  shortenPartLabel,
  type ExplodableItem,
  type RawLabelCandidate,
} from "@/lib/studio/explode";
import type { DesignSpec } from "@/lib/studio/spec-schema";

function specToExplodableItems(spec: DesignSpec): ExplodableItem[] {
  return spec.parts.map((part) => {
    const pos = part.position ?? [0, 0, 0];
    const size: [number, number, number] = [30, 15, 30];
    return {
      id: part.id,
      basePos: [pos[0], pos[1], pos[2]],
      size,
    };
  });
}

const FAMILIES = [
  { key: "drone", idea: "quadcopter drone" },
  { key: "car", idea: "RC car" },
  { key: "tank", idea: "modern battle tank" },
  { key: "hexapod", idea: "hexapod robot" },
  { key: "arm", idea: "robot arm" },
  { key: "aircraft", idea: "aeroplane" },
  { key: "hand", idea: "bionic hand" },
];

describe("Studio 3D Explode & Label Upgrade", () => {
  it("shortens verbose part labels while keeping key identifiers", () => {
    expect(shortenPartLabel("Suggested Prop 1 (CW)")).toBe("Prop 1 CW");
    expect(shortenPartLabel("Brushless Motor 3 (CCW)")).toBe("Motor 3 CCW");
    expect(shortenPartLabel("Flight Controller")).toBe("FC");
  });

  for (const fam of FAMILIES) {
    it(`keeps ${fam.key} parts within 0.01 mm of basePos at 0% explode`, () => {
      const brief = buildBriefFromIdea(fam.idea);
      const built = buildSpecFromVariant(brief);
      expect(built?.spec).toBeDefined();
      const spec = built!.spec;
      const items = specToExplodableItems(spec);
      const { results } = computeExplosionPlan(spec, items, 0);

      for (const item of items) {
        const res = results.get(item.id);
        expect(res).toBeDefined();
        const dx = Math.abs(res!.targetPos[0] - item.basePos[0]);
        const dy = Math.abs(res!.targetPos[1] - item.basePos[1]);
        const dz = Math.abs(res!.targetPos[2] - item.basePos[2]);
        expect(dx).toBeLessThanOrEqual(0.01);
        expect(dy).toBeLessThanOrEqual(0.01);
        expect(dz).toBeLessThanOrEqual(0.01);
      }
    });

    it(`produces non-zero, deterministic explode motion for ${fam.key} at 100%`, () => {
      const brief = buildBriefFromIdea(fam.idea);
      const built = buildSpecFromVariant(brief)!;
      const spec = built.spec;
      const items = specToExplodableItems(spec);
      const meta = buildAssemblyMetadata(spec);
      expect(meta.size).toBeGreaterThanOrEqual(spec.parts.length);

      const { results } = computeExplosionPlan(spec, items, 100);
      let moved = 0;
      for (const item of items) {
        const res = results.get(item.id)!;
        const dist = Math.hypot(
          res.offset[0],
          res.offset[1],
          res.offset[2]
        );
        if (dist > 1) moved += 1;
      }
      expect(moved).toBeGreaterThan(0);

      // Floor rule: NO exploded part bounding box may dip below the y = 0 ground grid!
      for (const item of items) {
        const res = results.get(item.id)!;
        const bottomY = res.targetPos[1] - Math.min(item.size[1], Math.max(...item.size)) / 2;
        expect(bottomY, `${fam.key} part ${item.id} dropped below ground grid (${bottomY})`).toBeGreaterThanOrEqual(0);
      }
    });
  }

  it("explodes tank cleanly: turret lifts above hull, barrel slides forward, tracks move laterally", () => {
    const brief = buildBriefFromIdea("modern battle tank");
    const built = buildSpecFromVariant(brief)!;
    const spec = built.spec;
    const items: ExplodableItem[] = [
      ...spec.parts.map((p) => ({ id: p.id, basePos: p.position, size: p.size })),
      ...(spec.shapes ?? []).map((s) => ({ id: s.id, basePos: s.position, size: s.size })),
    ];
    const { results } = computeExplosionPlan(spec, items, 100);
    const hull = results.get("hull_main")!;
    const turret = results.get("turret_shell")!;
    const barrel = results.get("gun_barrel")!;
    const trackTop = results.get("track_top")!;
    expect(turret.targetPos[1] - turret.basePos[1]).toBeGreaterThan(hull.targetPos[1] - hull.basePos[1] + 50);
    expect(barrel.targetPos[0] - barrel.basePos[0]).toBeGreaterThan(40);
    expect(Math.abs(barrel.targetPos[1] - barrel.basePos[1] - (turret.targetPos[1] - turret.basePos[1]))).toBeLessThan(1);
    expect(Math.abs(trackTop.offset[2])).toBeGreaterThan(30);
  });

  it("places drone propellers strictly above their paired motors at 100% explode", () => {
    const brief = buildBriefFromIdea("quadcopter drone");
    const built = buildSpecFromVariant(brief)!;
    const spec = built.spec;
    const items = specToExplodableItems(spec);
    const meta = buildAssemblyMetadata(spec);
    const { results } = computeExplosionPlan(spec, items, 100, { metadata: meta });

    const props = spec.parts.filter((p) =>
      `${p.label} ${p.libraryKey}`.toLowerCase().includes("prop")
    );
    const motors = spec.parts.filter((p) =>
      `${p.label} ${p.libraryKey}`.toLowerCase().includes("motor")
    );
    expect(props.length).toBeGreaterThan(0);
    expect(motors.length).toBeGreaterThan(0);

    for (const prop of props) {
      const pMeta = meta.get(prop.id);
      const pRes = results.get(prop.id);
      expect(pRes).toBeDefined();
      if (pMeta?.explode.parentId && results.has(pMeta.explode.parentId)) {
        const mRes = results.get(pMeta.explode.parentId)!;
        expect(pRes!.targetPos[1]).toBeGreaterThan(mRes.targetPos[1]);
        expect(Math.abs(pRes!.targetPos[0] - mRes.targetPos[0])).toBeLessThan(20);
        expect(Math.abs(pRes!.targetPos[2] - mRes.targetPos[2])).toBeLessThan(20);
      }
    }

    // Motors move further from center horizontally than at 0%
    const centerX =
      items.reduce((s, it) => s + it.basePos[0], 0) / Math.max(1, items.length);
    const centerZ =
      items.reduce((s, it) => s + it.basePos[2], 0) / Math.max(1, items.length);
    for (const motor of motors) {
      const mRes = results.get(motor.id)!;
      const baseDist = Math.hypot(
        mRes.basePos[0] - centerX,
        mRes.basePos[2] - centerZ
      );
      const targetDist = Math.hypot(
        mRes.targetPos[0] - centerX,
        mRes.targetPos[2] - centerZ
      );
      expect(targetDist).toBeGreaterThanOrEqual(baseDist);
    }
  });

  it("declutters overlapping label candidates to zero overlaps", () => {
    const candidates: RawLabelCandidate[] = Array.from({ length: 16 }, (_, i) => ({
      partId: `part-${i}`,
      text: shortenPartLabel(`Suggested Part ${i + 1} (CW)`),
      fullText: `Suggested Part ${i + 1} (CW)`,
      anchorX: 300 + (i % 3) * 4,
      anchorY: 220 + Math.floor(i / 3) * 3,
      priority: i < 4 ? 10 : 5,
    }));

    const placed = layoutDeclutteredLabels(candidates, {
      width: 640,
      height: 480,
      mode: "all",
      maxLabels: 12,
    });
    expect(placed.length).toBeGreaterThan(0);
    expect(placed.length).toBeLessThanOrEqual(12);
    expect(countLabelOverlaps(placed)).toBe(0);

    expect(
      layoutDeclutteredLabels(candidates, {
        width: 640,
        height: 480,
        mode: "off",
      })
    ).toEqual([]);

    expect(
      layoutDeclutteredLabels(candidates, {
        width: 640,
        height: 480,
        mode: "selected",
        selectedPartId: "part-2",
      }).map((l) => l.partId)
    ).toEqual(["part-2"]);
  });
});
