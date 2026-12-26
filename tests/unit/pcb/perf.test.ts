import { describe, expect, it } from "vitest";
import { runDrc } from "@/lib/pcb/drc";
import { RTree } from "@/lib/pcb/rtree";
import { createEmptyProject } from "@/lib/pcb/types";

describe("PCB Studio Performance Budget (2000 tracks, 500 pads)", () => {
  it("indexes and queries 2000 track segments + 500 pads smoothly", () => {
    const p = createEmptyProject("PerfBench");
    p.pcb.outline = [{ id: "o1", kind: "rect", x1: 0, y1: 0, x2: 120, y2: 100 }];

    for (let i = 0; i < 2000; i++) {
      const row = Math.floor(i / 50);
      const col = i % 50;
      p.pcb.tracks.push({
        id: `pt_${i}`,
        net: `N${i % 40}`,
        layer: i % 2 === 0 ? "F.Cu" : "B.Cu",
        x1: 2 + col * 2.2,
        y1: 2 + row * 2.2,
        x2: 2 + col * 2.2 + 1.5,
        y2: 2 + row * 2.2,
        width: 0.25,
      });
    }

    for (let i = 0; i < 250; i++) {
      const x = 4 + (i % 25) * 4.5;
      const y = 4 + Math.floor(i / 25) * 9;
      p.pcb.footprints.push({
        id: `pf_${i}`,
        footprintKey: "R_0805",
        ref: `R${i}`,
        value: "10k",
        x,
        y,
        rotation: 0,
        side: "F",
        pads: [
          { number: "1", type: "smd", shape: "rect", x: -0.95, y: 0, w: 0.9, h: 1.25, layers: ["F.Cu", "F.Mask"], net: `N${i % 40}` },
          { number: "2", type: "smd", shape: "rect", x: 0.95, y: 0, w: 0.9, h: 1.25, layers: ["F.Cu", "F.Mask"], net: `N${(i + 1) % 40}` },
        ],
        courtyard: { minX: -1.6, minY: -0.9, maxX: 1.6, maxY: 0.9 },
        silkLines: [],
        bodyHeightMm: 0.6,
        source: "bench",
        verified: false,
        licence: "MIT",
      });
    }

    const t0 = performance.now();
    const tree = new RTree<number>();
    tree.load(
      p.pcb.tracks.map((t, i) => ({
        id: t.id,
        minX: Math.min(t.x1, t.x2),
        minY: Math.min(t.y1, t.y2),
        maxX: Math.max(t.x1, t.x2),
        maxY: Math.max(t.y1, t.y2),
        data: i,
      }))
    );
    const tBuild = performance.now() - t0;

    const t1 = performance.now();
    const hits = tree.search({ minX: 20, minY: 20, maxX: 60, maxY: 50 });
    const tQuery = performance.now() - t1;

    const t2 = performance.now();
    const issues = runDrc(p.pcb);
    const tDrc = performance.now() - t2;

    console.log(
      `[PCB PERF] RTree build (2000 tracks): ${tBuild.toFixed(2)} ms | viewport query (${hits.length} hits): ${tQuery.toFixed(2)} ms | full DRC (2000 tracks + 500 pads, ${issues.length} issues): ${tDrc.toFixed(2)} ms`
    );

    expect(tBuild).toBeLessThan(100);
    expect(tQuery).toBeLessThan(20);
    expect(tDrc).toBeLessThan(5000);
  });
});
