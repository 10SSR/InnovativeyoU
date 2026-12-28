import { describe, expect, it } from "vitest";
import { buildBriefFromIdea } from "@/lib/studio/brief";
import { buildSpecFromVariant } from "@/lib/studio/variants";
import {
  buildCheckedNetlist,
  buildWiringDiagramSvg,
  recommendControllerForBuild,
} from "@/lib/studio/electronics";
import { classifySpecPart } from "@/lib/studio/explode";
import type { DesignSpec } from "@/lib/studio/spec-schema";

describe("Part A — Complete Electronics, Terminals, Netlist & Wiring Diagram", () => {
  it("classifies motors, servos, drivers, ESCs, switches, sensors & batteries as electronics", () => {
    const sampleParts = [
      { id: "m1", libraryKey: "n20_motor", sku: null, label: "Left Track Geared Motor", role: "actuator" as const, size: [30, 14, 14] as [number, number, number], position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], notes: "" },
      { id: "m2", libraryKey: "motor_brushless", sku: null, label: "Brushless Motor 1", role: "actuator" as const, size: [28, 28, 28] as [number, number, number], position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], notes: "" },
      { id: "s1", libraryKey: "sg90_servo", sku: null, label: "Tendon Servo 1", role: "actuator" as const, size: [24, 22, 11] as [number, number, number], position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], notes: "" },
      { id: "sw", libraryKey: "toggle_switch", sku: null, label: "Power Switch", role: "power" as const, size: [14, 12, 10] as [number, number, number], position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], notes: "" },
      { id: "d1", libraryKey: "l298n", sku: null, label: "L298N Motor Driver", role: "driver" as const, size: [43, 24, 43] as [number, number, number], position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], notes: "" },
      { id: "b1", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power" as const, size: [76, 21, 22] as [number, number, number], position: [0, 0, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], notes: "" },
    ];
    for (const p of sampleParts) {
      expect(classifySpecPart(p).layer, p.label).toBe("electronics");
    }
  });

  it("recommends the right controller per build type", () => {
    expect(recommendControllerForBuild({ isDrone: true })).toBe("flight_controller_board");
    expect(recommendControllerForBuild({ needsWifiOrBle: true })).toBe("esp32_devkit");
    expect(recommendControllerForBuild({ pinCount: 14 })).toBe("arduino_uno");
    expect(recommendControllerForBuild({ pinCount: 6 })).toBe("arduino_nano");
  });

  for (const idea of ["quadcopter drone", "RC car", "modern battle tank", "bionic hand", "robot arm", "aeroplane"]) {
    it(`builds a checked netlist and 2D SVG diagram with zero block errors for "${idea}"`, () => {
      const brief = buildBriefFromIdea(idea);
      const spec = buildSpecFromVariant(brief)!.spec;
      const netlist = buildCheckedNetlist(spec);

      expect(netlist.electronicPartIds.length).toBeGreaterThanOrEqual(3);
      expect(netlist.wires.length).toBeGreaterThanOrEqual(4);
      expect(
        netlist.issues.filter((i) => i.severity === "block"),
        `blocking issues on ${idea}: ${JSON.stringify(netlist.issues)}`
      ).toEqual([]);
      expect(netlist.ok).toBe(true);

      const svg = buildWiringDiagramSvg(spec, netlist);
      expect(svg).toContain("<svg");
      expect(svg).toContain("Wiring Diagram");
      expect(svg).toContain("Original concept. Not affiliated with any brand.");
    });
  }

  it("blocks DC motors connected without a driver", () => {
    const spec: DesignSpec = {
      specVersion: 1,
      title: "Unsafe Motor Build",
      summary: "Motor straight to Nano without driver",
      units: "mm",
      assumptions: [],
      openQuestions: [],
      parts: [
        { id: "mcu", libraryKey: "arduino_nano", sku: null, label: "Arduino Nano", role: "controller", size: [45, 10, 18], position: [0, 10, 0], rotation: [0, 0, 0], notes: "" },
        { id: "m1", libraryKey: "n20_motor", sku: null, label: "DC Motor", role: "actuator", size: [30, 14, 14], position: [40, 10, 0], rotation: [0, 0, 0], notes: "" },
        { id: "bat", libraryKey: "holder_18650", sku: null, label: "18650 Battery", role: "power", size: [76, 21, 22], position: [-40, 10, 0], rotation: [0, 0, 0], notes: "" },
      ],
      connections: [],
      animations: [],
    };
    const netlist = buildCheckedNetlist(spec);
    expect(netlist.ok).toBe(false);
    expect(netlist.issues.some((i) => i.id === "missing_dc_driver")).toBe(true);
    expect(netlist.safetyNotes.length).toBeGreaterThan(0);
  });
});
