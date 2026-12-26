import { describe, expect, it } from "vitest";
import {
  detectLayerRole,
  parseExcellonFile,
  parseGerberFile,
  parseManufacturingFile,
} from "@/lib/pcb/gerber-parser";
import {
  exportBoardBomCsv,
  exportExcellonDrill,
  exportGerberLayer,
  exportPickAndPlaceCsv,
} from "@/lib/pcb/gerber-writer";
import { createEmptyProject } from "@/lib/pcb/types";

/** Minimal independent RS-274X verifier (counts lines, flashes, and checks header/footer) */
function independentGerberCheck(gerber: string) {
  const hasFS = /%FSLAX\d\dY\d\d\*%/.test(gerber);
  const hasUnit = /%MO(MM|IN)\*%/.test(gerber);
  const hasEnd = /M02\*/.test(gerber);
  const draws = (gerber.match(/D01\*/g) ?? []).length;
  const flashes = (gerber.match(/D03\*/g) ?? []).length;
  return { hasFS, hasUnit, hasEnd, draws, flashes };
}

describe("Gerber RS-274X / X2 & Excellon parser/writer round-trip", () => {
  it("detects layer roles from filenames and X2 attributes", () => {
    expect(detectLayerRole("board-F_Cu.gtl")).toBe("top_copper");
    expect(detectLayerRole("board-B_Cu.gbl")).toBe("bottom_copper");
    expect(detectLayerRole("board-Edge_Cuts.gm1")).toBe("outline");
    expect(detectLayerRole("board-PTH.drl")).toBe("drill_pth");
    expect(detectLayerRole("board-NPTH.drl")).toBe("drill_npth");
    expect(detectLayerRole("unknown.gbr", { FileFunction: "Legend,Top" })).toBe("top_silk");
  });

  it("round-trips board copper, outline, and drills through parser & independent check", () => {
    const project = createEmptyProject("TestBoard");
    project.pcb.outline = [{ id: "o1", kind: "rect", x1: 0, y1: 0, x2: 30, y2: 20 }];
    project.pcb.tracks = [
      { id: "t1", net: "VCC", layer: "F.Cu", x1: 2, y1: 2, x2: 12, y2: 2, width: 0.3 },
      { id: "t2", net: "GND", layer: "B.Cu", x1: 2, y1: 10, x2: 20, y2: 10, width: 0.4 },
    ];
    project.pcb.vias = [{ id: "v1", net: "VCC", x: 12, y: 2, size: 0.8, drill: 0.4, layers: ["F.Cu", "B.Cu"] }];
    project.pcb.footprints = [
      {
        id: "fp1",
        footprintKey: "R_0805",
        ref: "R1",
        value: "330R",
        x: 10,
        y: 5,
        rotation: 0,
        side: "F",
        pads: [
          { number: "1", type: "smd", shape: "rect", x: -0.95, y: 0, w: 0.9, h: 1.25, layers: ["F.Cu", "F.Mask", "F.Paste"], net: "VCC" },
          { number: "2", type: "smd", shape: "rect", x: 0.95, y: 0, w: 0.9, h: 1.25, layers: ["F.Cu", "F.Mask", "F.Paste"], net: "LED_A" },
        ],
        courtyard: { minX: -1.6, minY: -1, maxX: 1.6, maxY: 1 },
        silkLines: [],
        bodyHeightMm: 0.6,
        source: "test",
        verified: false,
        licence: "MIT",
      },
    ];

    const fcu = exportGerberLayer(project.pcb, "F.Cu", "TestBoard");
    const ind = independentGerberCheck(fcu);
    expect(ind.hasFS).toBe(true);
    expect(ind.hasUnit).toBe(true);
    expect(ind.hasEnd).toBe(true);
    expect(ind.draws).toBe(1);
    expect(ind.flashes).toBe(3); // 1 via + 2 pads

    const parsedFcu = parseGerberFile(fcu, "TestBoard-F_Cu.gtl");
    expect(parsedFcu.role).toBe("top_copper");
    expect(parsedFcu.nets).toContain("VCC");
    expect(parsedFcu.nets).toContain("LED_A");
    expect(parsedFcu.primitives.filter((p) => p.kind === "line").length).toBe(1);
    expect(parsedFcu.primitives.filter((p) => p.kind === "flash").length).toBe(3);

    const outlineGbr = exportGerberLayer(project.pcb, "Edge.Cuts", "TestBoard");
    const parsedOutline = parseGerberFile(outlineGbr, "TestBoard-Edge_Cuts.gm1");
    expect(parsedOutline.bbox.maxX - parsedOutline.bbox.minX).toBeCloseTo(30.1, 2);
    expect(parsedOutline.bbox.maxY - parsedOutline.bbox.minY).toBeCloseTo(20.1, 2);

    const drl = exportExcellonDrill(project.pcb, "PTH");
    const parsedDrl = parseExcellonFile(drl, "TestBoard-PTH.drl");
    expect(parsedDrl.role).toBe("drill_pth");
    expect(parsedDrl.drills.length).toBe(1);
    expect(parsedDrl.drills[0]!.diameterMm).toBeCloseTo(0.4, 3);
    expect(parsedDrl.drills[0]!.count).toBe(1);

    expect(exportPickAndPlaceCsv(project.pcb)).toContain("R1,\"330R\",R_0805");
    expect(exportBoardBomCsv(project.pcb)).toContain("\"R1\",\"330R\",\"R_0805\",1");
  });

  it("reports honest warnings on invalid files", () => {
    const bad = parseManufacturingFile("not a gerber file at all", "broken.gbr");
    expect(bad.warnings.length).toBeGreaterThan(0);
    expect(bad.primitives.length).toBe(0);
  });
});
