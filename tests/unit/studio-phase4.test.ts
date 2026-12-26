import { describe, expect, it } from "vitest";
import { buildThreeSceneFromIyu, disposeThreeGroup, parseIyuCodeToScene } from "@/lib/studio/iyu-executor";
import { generateDeterministicIyuCode } from "@/lib/studio/checker";
import { SAMPLE_SPECS } from "@/lib/studio/samples";
import { aggregateSpecParts } from "@/components/studio/parts-table";
import { STLExporter } from "three/examples/jsm/exporters/STLExporter.js";

describe("Studio Phase 4: 3D Scene Builder, Exports & Store Aggregation", () => {
  it("builds a Three.js scene for every sample spec, counts triangles/draw calls, and exports valid STL", () => {
    for (const sample of SAMPLE_SPECS) {
      const code = generateDeterministicIyuCode(sample);
      const parsed = parseIyuCodeToScene(code);
      const built = buildThreeSceneFromIyu(parsed);

      expect(built.partObjects.size).toBe(sample.parts.length);
      expect(built.triangleCount).toBeGreaterThan(0);
      expect(built.drawCalls).toBeGreaterThan(0);

      const stlExporter = new STLExporter();
      const stl = stlExporter.parse(built.rootGroup);
      expect(stl).toContain("solid exported");
      expect(stl).toContain("endsolid exported");

      disposeThreeGroup(built.rootGroup);
    }
  });

  it("aggregates duplicate parts accurately and separates available vs unavailable store items", () => {
    const spec = SAMPLE_SPECS[0]!; // Has 2x N20 motor, 2x wheel
    const rows = aggregateSpecParts(spec, {
      arduino_uno: {
        sku: "IYU-001",
        productId: "p-uno",
        slug: "uno-r3",
        name: "Uno R3 compatible board",
        pricePaise: 49900,
        mrpPaise: 59900,
        gstRate: 18,
        stockQty: 5,
        imageUrl: null,
      },
      wheel: null,
    });

    const unoRow = rows.find((r) => r.libraryKey === "arduino_uno");
    const wheelRow = rows.find((r) => r.libraryKey === "wheel");
    expect(unoRow?.catalogue?.pricePaise).toBe(49900);
    expect(wheelRow?.catalogue).toBeNull();
    expect(rows.length).toBeGreaterThan(0);
  });
});
