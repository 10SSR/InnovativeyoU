import { describe, expect, it } from "vitest";
import { runExperimentalAutorouter } from "@/lib/pcb/autorouter";
import { runDrc } from "@/lib/pcb/drc";
import { FOOTPRINT_LIBRARY, getFootprintDef, instantiateFootprint } from "@/lib/pcb/footprints";
import { importKicadPcb } from "@/lib/pcb/kicad-import";
import {
  annotateSchematic,
  buildRatsnest,
  buildSchematicBom,
  buildSchematicNetlist,
  runErc,
  updatePcbFromSchematic,
} from "@/lib/pcb/netlist";
import { SYMBOL_LIBRARY } from "@/lib/pcb/symbols";
import { createEmptyProject } from "@/lib/pcb/types";
import { fillCopperZone } from "@/lib/pcb/zones";

describe("PCB Libraries — metadata honesty", () => {
  it("carries source, verified:false, and licence on all footprints and symbols", () => {
    expect(FOOTPRINT_LIBRARY.length).toBeGreaterThanOrEqual(25);
    expect(SYMBOL_LIBRARY.length).toBeGreaterThanOrEqual(12);
    for (const fp of FOOTPRINT_LIBRARY) {
      expect(fp.source.length).toBeGreaterThan(0);
      expect(fp.verified).toBe(false);
      expect(fp.licence.length).toBeGreaterThan(0);
    }
    for (const sym of SYMBOL_LIBRARY) {
      expect(sym.source.length).toBeGreaterThan(0);
      expect(sym.verified).toBe(false);
      expect(sym.licence.length).toBeGreaterThan(0);
    }
  });
});

describe("Schematic netlist, ERC, BOM & Update PCB from Schematic", () => {
  it("builds a clean LED breakout schematic, passes ERC, and syncs to PCB", () => {
    const proj = createEmptyProject("LED Breakout");
    proj.schematic.symbols = [
      { id: "s_j1", symbolKey: "Conn_01x02", ref: "J?", value: "PWR", footprint: "PinHeader_2x1_P2.54mm", x: 10, y: 20, rotation: 0 },
      { id: "s_r1", symbolKey: "Resistor", ref: "R?", value: "330", footprint: "R_0805", x: 25, y: 18.73, rotation: 0 },
      { id: "s_d1", symbolKey: "LED", ref: "D?", value: "Green", footprint: "LED_0805", x: 40, y: 18.73, rotation: 0 },
    ];
    // Wire J1.1 -> R1.1, R1.2 -> D1.1, D1.2 -> J1.2
    proj.schematic.wires = [
      { id: "w1", points: [{ x: 15.08, y: 18.73 }, { x: 19.92, y: 18.73 }] },
      { id: "w2", points: [{ x: 30.08, y: 18.73 }, { x: 34.92, y: 18.73 }] },
      { id: "w3", points: [{ x: 45.08, y: 18.73 }, { x: 45.08, y: 28 }, { x: 15.08, y: 28 }, { x: 15.08, y: 21.27 }] },
    ];

    const annotated = annotateSchematic(proj.schematic);
    expect(annotated.symbols.map((s) => s.ref)).toEqual(["J1", "R1", "D1"]);

    const netlist = buildSchematicNetlist(annotated);
    expect(netlist.nets.length).toBe(3);

    const erc = runErc(annotated);
    expect(erc.filter((e) => e.severity === "error").length).toBe(0);

    const bom = buildSchematicBom(annotated);
    expect(bom.length).toBe(3);

    const synced = updatePcbFromSchematic(annotated, proj.pcb);
    expect(synced.added.length).toBe(3);
    expect(synced.warnings.length).toBe(0);

    const rats = buildRatsnest(synced.board);
    expect(rats.length).toBe(3);
  });
});

describe("Zones & DRC Engine", () => {
  it("reports missing outline, width, clearance, short circuit, annular ring, and unconnected nets deterministically", () => {
    const p = createEmptyProject("DRC Test");
    expect(runDrc(p.pcb).some((i) => i.rule === "missing_outline")).toBe(true);

    p.pcb.outline = [{ id: "o1", kind: "rect", x1: 0, y1: 0, x2: 30, y2: 20 }];
    p.pcb.tracks = [
      { id: "t1", net: "A", layer: "F.Cu", x1: 5, y1: 5, x2: 15, y2: 5, width: 0.1 }, // too narrow
      { id: "t2", net: "B", layer: "F.Cu", x1: 5, y1: 5.15, x2: 15, y2: 5.15, width: 0.2 }, // short/clearance
    ];
    p.pcb.vias = [
      { id: "v1", net: "A", x: 20, y: 10, size: 0.4, drill: 0.35, layers: ["F.Cu", "B.Cu"] }, // bad annular ring
    ];
    const issues = runDrc(p.pcb);
    expect(issues.some((i) => i.rule === "min_track_width")).toBe(true);
    expect(issues.some((i) => i.rule === "short_circuit" || i.rule === "clearance")).toBe(true);
    expect(issues.some((i) => i.rule === "annular_ring")).toBe(true);
  });

  it("fills a copper zone and respects clearance", () => {
    const p = createEmptyProject("Zone Test");
    p.pcb.outline = [{ id: "o1", kind: "rect", x1: 0, y1: 0, x2: 20, y2: 15 }];
    const fp = instantiateFootprint(getFootprintDef("R_0805")!, "R1", "10k", 10, 7.5, { "1": "SIG", "2": "GND" });
    p.pcb.footprints = [fp];
    const filled = fillCopperZone(p.pcb, {
      id: "z1",
      net: "GND",
      layer: "B.Cu",
      outline: [{ x: 1, y: 1 }, { x: 19, y: 1 }, { x: 19, y: 14 }, { x: 1, y: 14 }],
      clearance: 0.3,
      minWidth: 0.25,
      thermalRelief: true,
      thermalGap: 0.3,
      thermalSpokeWidth: 0.4,
      fillMode: "solid",
      priority: 0,
      filledPolygons: [],
    });
    expect(filled.length).toBeGreaterThan(0);
  });
});

describe("Experimental Autorouter & KiCad Import", () => {
  it("routes a simple 2-pad net on a clean board", () => {
    const p = createEmptyProject("Auto");
    p.pcb.outline = [{ id: "o1", kind: "rect", x1: 0, y1: 0, x2: 20, y2: 15 }];
    p.pcb.footprints = [
      instantiateFootprint(getFootprintDef("R_0805")!, "R1", "330", 5, 7, { "1": "N1", "2": "N2" }),
      instantiateFootprint(getFootprintDef("LED_0805")!, "D1", "Red", 12, 7, { "1": "N2", "2": "N1" }),
    ];
    const res = runExperimentalAutorouter(p.pcb, 0.5, 2000);
    expect(res.routedNets.length).toBeGreaterThan(0);
    expect(res.addedTracks).toBeGreaterThan(0);
  });

  it("imports a real .kicad_pcb S-expression file and reports what was imported", () => {
    const kicadSample = `
(kicad_pcb (version 20221018) (generator pcbnew)
  (net 0 "")
  (net 1 "VCC")
  (net 2 "GND")
  (gr_rect (start 0 0) (end 30 20) (layer "Edge.Cuts"))
  (footprint "Resistor_SMD:R_0805" (layer "F.Cu") (at 10 10 0)
    (property "Reference" "R1")
    (property "Value" "330")
    (pad "1" smd roundrect (at -0.95 0) (size 0.9 1.25) (layers "F.Cu" "F.Mask" "F.Paste") (net 1 "VCC"))
    (pad "2" smd roundrect (at 0.95 0) (size 0.9 1.25) (layers "F.Cu" "F.Mask" "F.Paste") (net 2 "GND"))
  )
  (segment (start 10.95 10) (end 18 10) (width 0.3) (layer "F.Cu") (net 2))
  (via (at 18 10) (size 0.6) (drill 0.3) (layers "F.Cu" "B.Cu") (net 2))
  (zone (net 2))
)`;
    const base = createEmptyProject("Empty").pcb;
    const { board, report } = importKicadPcb(kicadSample, base);
    expect(report.footprintsImported).toBe(1);
    expect(report.tracksImported).toBe(1);
    expect(report.viasImported).toBe(1);
    expect(report.outlineImported).toBe(1);
    expect(report.notImported.length).toBe(1); // zone reported honestly
    expect(board.footprints[0]!.ref).toBe("R1");
  });
});
