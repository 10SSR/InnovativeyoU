import { describe, expect, it } from "vitest";
import { buildCircuitNetlist, pinKey } from "@/lib/workspace/sim/canvas/netlist";
import { CIRCUIT_EXAMPLES } from "@/lib/workspace/sim/canvas/examples";
import { getPinWorldPosition, getResistorBands } from "@/lib/workspace/sim/canvas/parts-catalog";
import type { CanvasPart, CanvasWire } from "@/lib/workspace/sim/canvas/types";

describe("Circuit Canvas: Breadboard Connectivity, Netlist & Examples", () => {
  it("connects holes in the same 5-hole strip (a1..e1) and isolates across centre gap (e1 vs f1)", () => {
    const bb: CanvasPart = {
      id: "bb1",
      kind: "breadboard",
      x: 0,
      y: 0,
      rotation: 0,
      flipped: false,
      props: { breadboardSize: "half400", splitRails: false },
    };
    // Place two wires touching a1 and e1 vs f1 so those nets appear
    const w1: CanvasWire = { id: "w1", from: { partId: "bb1", pinId: "a1" }, to: { partId: "r1", pinId: "1" }, color: "#f00", bendPoints: [] };
    const w2: CanvasWire = { id: "w2", from: { partId: "bb1", pinId: "f1" }, to: { partId: "r1", pinId: "2" }, color: "#00f", bendPoints: [] };
    const r1: CanvasPart = { id: "r1", kind: "resistor", x: 500, y: 500, rotation: 0, flipped: false, props: { resistorOhms: 220 } };

    const res = buildCircuitNetlist([bb, r1], [w1, w2]);
    const netA1 = res.pinToNet.get(pinKey("bb1", "a1"));
    const netE1 = res.pinToNet.get(pinKey("bb1", "e1"));
    const netF1 = res.pinToNet.get(pinKey("bb1", "f1"));

    expect(netA1).toBeTruthy();
    expect(netA1).toBe(netE1); // same 5-hole strip!
    expect(netE1).not.toBe(netF1); // centre gap NOT connected!
  });

  it("connects both ends of continuous power rail, and splits when splitRails is true", () => {
    const r1: CanvasPart = { id: "r1", kind: "resistor", x: 500, y: 500, rotation: 0, flipped: false, props: {} };
    const w: CanvasWire = { id: "w", from: { partId: "bb1", pinId: "tp_0" }, to: { partId: "r1", pinId: "1" }, color: "#f00", bendPoints: [] };
    const w2: CanvasWire = { id: "w2", from: { partId: "bb1", pinId: "tp_19" }, to: { partId: "r1", pinId: "2" }, color: "#f00", bendPoints: [] };

    const bbCont: CanvasPart = { id: "bb1", kind: "breadboard", x: 0, y: 0, rotation: 0, flipped: false, props: { breadboardSize: "half400", splitRails: false } };
    const contNet = buildCircuitNetlist([bbCont, r1], [w, w2]);
    expect(contNet.pinToNet.get(pinKey("bb1", "tp_0"))).toBe(contNet.pinToNet.get(pinKey("bb1", "tp_19")));

    const bbSplit: CanvasPart = { ...bbCont, props: { breadboardSize: "half400", splitRails: true } };
    const splitNet = buildCircuitNetlist([bbSplit, r1], [w, w2]);
    expect(splitNet.pinToNet.get(pinKey("bb1", "tp_0"))).not.toBe(splitNet.pinToNet.get(pinKey("bb1", "tp_19")));
  });

  it("flags a shorted 5V to GND connection as fail", () => {
    const uno: CanvasPart = { id: "u1", kind: "uno", x: 0, y: 0, rotation: 0, flipped: false, props: {} };
    const shortWire: CanvasWire = {
      id: "short",
      from: { partId: "u1", pinId: "5V" },
      to: { partId: "u1", pinId: "GND" },
      color: "#ef4444",
      bendPoints: [],
    };
    const res = buildCircuitNetlist([uno], [shortWire]);
    expect(res.shorted5vGnd).toBe(true);
    expect(res.checks.some((c) => c.severity === "fail" && c.id === "short-5v-gnd")).toBe(true);
  });

  it("all 5 built-in examples have valid netlists with no 5V-GND shorts", () => {
    for (const ex of CIRCUIT_EXAMPLES) {
      const res = buildCircuitNetlist(ex.state.parts, ex.state.wires);
      expect(res.shorted5vGnd, `Example ${ex.id} must not short 5V to GND`).toBe(false);
      expect(res.nets.length).toBeGreaterThan(0);
    }
  });

  it("computes rotated pin world positions and resistor colour bands", () => {
    const r: CanvasPart = { id: "r1", kind: "resistor", x: 100, y: 100, rotation: 0, flipped: false, props: { resistorOhms: 220 } };
    const p1 = getPinWorldPosition(r, "1");
    const p2 = getPinWorldPosition(r, "2");
    expect(p1?.x).toBe(100);
    expect(p2?.x).toBe(164);

    const bands = getResistorBands(220);
    expect(bands[0]).toBe("#dc2626"); // 2 = red
    expect(bands[1]).toBe("#dc2626"); // 2 = red
  });
});
