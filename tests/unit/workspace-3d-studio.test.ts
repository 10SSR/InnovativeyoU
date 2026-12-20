import { describe, expect, it } from "vitest";
import {
  checkAabbCollision,
  computeMeshMetrics,
  createSketchExtrudeGeometry,
  exportGeometryTo3mfBlob,
  exportGeometryToAsciiStl,
  parse3mfToGeometry,
  parseAsciiStl,
  parseObjToGeometry,
} from "@/lib/workspace/studio3d/cad-kernel";
import { sliceGeometryToGcode } from "@/lib/workspace/studio3d/slicer";

describe("Phase 8: 3D Studio Kernel, Importers & G-code Slicer", () => {
  it("computes exact volume and bounding box for a 20x20x20 mm test cube", () => {
    const cube = createSketchExtrudeGeometry({
      widthMm: 20,
      depthMm: 20,
      heightMm: 20,
      filletMm: 0,
    });
    const metrics = computeMeshMetrics(cube);
    expect(metrics.sizeX).toBeCloseTo(20, 2);
    expect(metrics.sizeY).toBeCloseTo(20, 2);
    expect(metrics.sizeZ).toBeCloseTo(20, 2);
    expect(metrics.volumeMm3).toBeCloseTo(8000, 0);
  });

  it("supports sketch -> extrude -> fillet -> STL export and import", () => {
    const filleted = createSketchExtrudeGeometry({
      widthMm: 40,
      depthMm: 30,
      heightMm: 10,
      filletMm: 4,
    });
    const stl = exportGeometryToAsciiStl(filleted, "filleted_box");
    expect(stl).toContain("solid filleted_box");
    expect(stl).toContain("endsolid filleted_box");

    const loaded = parseAsciiStl(stl);
    const loadedMetrics = computeMeshMetrics(loaded);
    expect(loadedMetrics.sizeX).toBeCloseTo(40, 1);
    expect(loadedMetrics.sizeY).toBeCloseTo(30, 1);
    expect(loadedMetrics.sizeZ).toBeCloseTo(10, 1);
  });

  it("imports OBJ and round-trips 3MF archives", async () => {
    const obj = [
      "v 0 0 0",
      "v 10 0 0",
      "v 10 10 0",
      "v 0 10 0",
      "f 1 2 3",
      "f 1 3 4",
    ].join("\n");
    const objGeo = parseObjToGeometry(obj);
    expect(computeMeshMetrics(objGeo).triangleCount).toBe(2);

    const cube = createSketchExtrudeGeometry({ widthMm: 10, depthMm: 10, heightMm: 10 });
    const blob3mf = await exportGeometryTo3mfBlob(cube, "cube");
    const parsed3mf = await parse3mfToGeometry(await blob3mf.arrayBuffer());
    expect(computeMeshMetrics(parsed3mf).volumeMm3).toBeCloseTo(1000, 0);
  });

  it("slices a 20mm cube into valid G-code with 100 layers at 0.2mm", () => {
    const cube = createSketchExtrudeGeometry({ widthMm: 20, depthMm: 20, heightMm: 20 });
    const res = sliceGeometryToGcode(cube, { layerHeightMm: 0.2, infillPct: 20 });
    expect(res.layerCount).toBe(100);
    expect(res.gcode).toContain("G28");
    expect(res.gcode).toContain(";LAYER:0");
    expect(res.gcode).toMatch(/G1 X[\d.]+ Y[\d.]+ Z[\d.]+ E[\d.]+/);
    expect(res.filamentGrams).toBeGreaterThan(0);
  });

  it("detects 3D AABB collision between parts", () => {
    expect(
      checkAabbCollision(
        { min: [0, 0, 0], max: [20, 20, 20] },
        { min: [10, 10, 10], max: [30, 30, 30] }
      )
    ).toBe(true);
    expect(
      checkAabbCollision(
        { min: [0, 0, 0], max: [10, 10, 10] },
        { min: [20, 20, 20], max: [30, 30, 30] }
      )
    ).toBe(false);
  });
});
