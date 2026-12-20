import { describe, expect, it } from "vitest";
import { DEBUG_SYMPTOM_FLOWS, derivePossibleCauses } from "@/lib/workspace/debug-flows";
import { runDesignChecks, type DesignCheckBomPart } from "@/lib/workspace/rules";

describe("Phase 9: Debug Assistant & Test Plan", () => {
  it("provides guided Yes/No flows for all 8 hardware symptoms", () => {
    expect(DEBUG_SYMPTOM_FLOWS).toHaveLength(8);
    for (const flow of DEBUG_SYMPTOM_FLOWS) {
      expect(flow.steps.length).toBeGreaterThan(0);
    }
  });

  it("derives possible causes from real Design Check failures", () => {
    const parts: DesignCheckBomPart[] = [
      {
        id: "bat",
        sku: "BAT-1",
        name: "Li-ion",
        qty: 1,
        pinData: {
          sku: "BAT-1",
          partName: "Li-ion",
          verified: true,
          componentRole: "battery",
          logicLevelV: null,
          operatingVoltageMinV: 3.7,
          operatingVoltageMaxV: 4.2,
          typicalCurrentMa: null,
          maxCurrentMa: null,
          supplyMaxCurrentMa: 300,
          sourceNote: "",
          pins: [],
        },
      },
      {
        id: "mot",
        sku: "MOT-1",
        name: "DC Motor",
        qty: 1,
        pinData: {
          sku: "MOT-1",
          partName: "DC Motor",
          verified: true,
          componentRole: "motor",
          logicLevelV: null,
          operatingVoltageMinV: 3,
          operatingVoltageMaxV: 6,
          typicalCurrentMa: 500,
          maxCurrentMa: 900,
          supplyMaxCurrentMa: null,
          sourceNote: "",
          pins: [],
        },
      },
    ];
    const report = runDesignChecks(parts, []);
    const causes = derivePossibleCauses("random_resets", report);
    expect(causes.length).toBeGreaterThan(0);
    expect(causes[0]).toContain("Possible cause:");
  });
});
