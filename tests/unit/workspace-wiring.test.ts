import { describe, expect, it } from "vitest";
import {
  buildProjectWiringGuide,
  renderProjectWiringDiagram,
} from "@/lib/workspace/wiring-diagram";
import type { DesignCheckBomPart, DesignCheckConnection } from "@/lib/workspace/rules";

describe("Phase 4: Deterministic Wiring Diagrams", () => {
  const bom: DesignCheckBomPart[] = [
    { id: "p1", sku: "IYU-001", name: "Uno R3", qty: 1, pinData: null },
    { id: "p2", sku: "HC-SR04", name: "HC-SR04", qty: 1, pinData: null },
  ];

  const conns: DesignCheckConnection[] = [
    { id: "c1", fromPart: "Uno R3", fromPin: "5V", toPart: "HC-SR04", toPin: "VCC", role: "power" },
    { id: "c2", fromPart: "Uno R3", fromPin: "GND", toPart: "HC-SR04", toPin: "GND", role: "ground" },
    { id: "c3", fromPart: "Uno R3", fromPin: "D9", toPart: "HC-SR04", toPin: "TRIG", role: "signal" },
  ];

  it("groups connections into cumulative steps by role", () => {
    const guide = buildProjectWiringGuide("Range Finder", bom, conns);
    expect(guide.steps).toHaveLength(2);
    expect(guide.steps[0]?.title).toContain("Power");
    expect(guide.steps[1]?.title).toContain("Signal");
    expect(guide.wiringTable).toHaveLength(3);
  });

  it("renders deterministic SVG for both step view and full overview", () => {
    const step0 = renderProjectWiringDiagram("Range Finder", bom, conns, 0);
    expect(step0.svg).toContain("<svg");
    expect(step0.svg).toContain("Uno R3");
    expect(step0.svg).toContain("HC-SR04");

    const full = renderProjectWiringDiagram("Range Finder", bom, conns, "full");
    expect(full.svg).toContain("<svg");
    expect(full.svg).toContain("Complete Wiring Overview");
    expect(full.svg).toContain("TRIG");
  });

  it("handles empty connections cleanly", () => {
    const empty = renderProjectWiringDiagram("Empty Project", bom, [], "full");
    expect(empty.svg).toContain("<svg");
    expect(empty.steps).toHaveLength(1);
  });
});
