import { describe, expect, it } from "vitest";
import { CommandStack } from "@/lib/pcb/commands";
import {
  checkOutlineClosed,
  offsetPolygon,
  pointInPolygon,
  pointToSegmentDistance,
  polygonArea,
  route45Elbow,
  segmentToSegmentDistance,
} from "@/lib/pcb/geometry";
import { RTree } from "@/lib/pcb/rtree";
import { createEmptyProject, migratePcbProject } from "@/lib/pcb/types";
import { formatCoord, milToMm, mmToMil, mmToNm, nmToMm, snapMm } from "@/lib/pcb/units";

describe("PCB Core Engine — Units", () => {
  it("converts mm <-> nm <-> mil accurately", () => {
    expect(mmToNm(2.54)).toBe(2_540_000);
    expect(nmToMm(2_540_000)).toBe(2.54);
    expect(mmToMil(25.4)).toBeCloseTo(1000, 5);
    expect(milToMm(100)).toBeCloseTo(2.54, 5);
  });

  it("snaps to grid and formats coordinates", () => {
    expect(snapMm(1.3, 0.5)).toBe(1.5);
    expect(snapMm(1.2, 0.5)).toBe(1.0);
    expect(formatCoord(2.54, "mm")).toBe("2.540 mm");
    expect(formatCoord(2.54, "mil")).toBe("100.0 mil");
  });
});

describe("PCB Core Engine — Geometry", () => {
  it("computes point-to-segment and segment-to-segment distances", () => {
    expect(pointToSegmentDistance({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBeCloseTo(3, 6);
    expect(segmentToSegmentDistance({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 5, y: 2 }, { x: 5, y: 10 })).toBeCloseTo(2, 6);
    expect(segmentToSegmentDistance({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(0);
  });

  it("handles polygon area, point-in-polygon, and offset", () => {
    const sq = [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
    ];
    expect(polygonArea(sq)).toBeCloseTo(100, 6);
    expect(pointInPolygon({ x: 5, y: 5 }, sq)).toBe(true);
    expect(pointInPolygon({ x: 15, y: 5 }, sq)).toBe(false);
    const shrunk = offsetPolygon(sq, -1);
    expect(polygonArea(shrunk)).toBeCloseTo(64, 4);
  });

  it("detects closed and open board outlines", () => {
    const closed = checkOutlineClosed([
      { start: { x: 0, y: 0 }, end: { x: 30, y: 0 } },
      { start: { x: 30, y: 0 }, end: { x: 30, y: 20 } },
      { start: { x: 30, y: 20 }, end: { x: 0, y: 20 } },
      { start: { x: 0, y: 20 }, end: { x: 0, y: 0 } },
    ]);
    expect(closed.closed).toBe(true);
    expect(closed.loops.length).toBe(1);

    const open = checkOutlineClosed([
      { start: { x: 0, y: 0 }, end: { x: 30, y: 0 } },
      { start: { x: 30, y: 0 }, end: { x: 30, y: 20 } },
    ]);
    expect(open.closed).toBe(false);
    expect(open.openEndpoints.length).toBe(2);
  });

  it("generates 45-degree routing elbows", () => {
    const pts = route45Elbow({ x: 0, y: 0 }, { x: 10, y: 4 });
    expect(pts.length).toBe(3);
    expect(pts[1]).toEqual({ x: 6, y: 0 });
  });
});

describe("PCB Core Engine — R-Tree", () => {
  it("bulk-loads, inserts, and searches accurately with 2000 items", () => {
    const items = Array.from({ length: 2000 }, (_, i) => ({
      id: `t${i}`,
      minX: (i % 50) * 2,
      minY: Math.floor(i / 50) * 2,
      maxX: (i % 50) * 2 + 1,
      maxY: Math.floor(i / 50) * 2 + 1,
      data: i,
    }));
    const tree = new RTree<number>();
    tree.load(items);
    expect(tree.size).toBe(2000);
    const hit = tree.search({ minX: 1.5, minY: 1.5, maxX: 5.5, maxY: 5.5 });
    expect(hit.length).toBeGreaterThanOrEqual(4);
    expect(hit.some((h) => h.id === "t51")).toBe(true);
    tree.insert({ id: "extra", minX: 500, minY: 500, maxX: 502, maxY: 502, data: 9999 });
    expect(tree.search({ minX: 499, minY: 499, maxX: 503, maxY: 503 }).map((h) => h.id)).toEqual(["extra"]);
  });
});

describe("PCB Core Engine — CommandStack & Migration", () => {
  it("undoes and redoes 20 steps back to exact start state", () => {
    const initial = { count: 0, items: [] as string[] };
    const stack = new CommandStack(initial);
    for (let i = 1; i <= 20; i++) {
      stack.commit({ count: i, items: [...stack.state.items, `i${i}`] }, `step ${i}`);
    }
    expect(stack.undoCount).toBe(20);
    for (let i = 0; i < 20; i++) {
      expect(stack.undo()).not.toBeNull();
    }
    expect(stack.state).toEqual(initial);
    expect(stack.redoCount).toBe(20);
    for (let i = 0; i < 20; i++) {
      expect(stack.redo()).not.toBeNull();
    }
    expect(stack.state.count).toBe(20);
  });

  it("creates and migrates versioned project JSON", () => {
    const p = createEmptyProject("Breakout");
    const migrated = migratePcbProject({ ...p, name: "Breakout v2" });
    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.name).toBe("Breakout v2");
    expect(migrated.pcb.setup.rules.verified).toBe(false);
  });
});
