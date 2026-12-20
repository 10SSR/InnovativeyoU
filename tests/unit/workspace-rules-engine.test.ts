import { describe, expect, it, vi } from "vitest";
import {
  runDesignChecks,
  type DesignCheckBomPart,
  type DesignCheckConnection,
  type PartPinProfile,
} from "@/lib/workspace/rules";

const mockRequireAdminUser = vi.fn();
vi.mock("@/lib/security/auth", () => ({
  requireAdminUser: (...args: unknown[]) => mockRequireAdminUser(...args),
}));
vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({}),
}));

function makePinProfile(overrides: Partial<PartPinProfile> = {}): PartPinProfile {
  return {
    sku: "SKU-1",
    partName: "Test Part",
    verified: true,
    componentRole: "mcu",
    logicLevelV: 3.3,
    operatingVoltageMinV: 3.0,
    operatingVoltageMaxV: 3.6,
    typicalCurrentMa: 80,
    maxCurrentMa: 200,
    supplyMaxCurrentMa: null,
    sourceNote: "Datasheet",
    pins: [
      { name: "3V3", role: "power" },
      { name: "GND", role: "ground" },
      { name: "GPIO4", role: "gpio" },
      { name: "GPIO6", role: "reserved" },
    ],
    ...overrides,
  };
}

describe("Phase 3: Design Checks Pure Rules Engine", () => {
  it("flags unverified or missing pin data as 'Not verified, check the datasheet' and never passes it", () => {
    const parts: DesignCheckBomPart[] = [
      { id: "p1", sku: "SKU-X", name: "Mystery Sensor", qty: 1, pinData: null },
      {
        id: "p2",
        sku: "SKU-Y",
        name: "Draft Board",
        qty: 1,
        pinData: makePinProfile({ verified: false, partName: "Draft Board" }),
      },
    ];
    const report = runDesignChecks(parts, []);
    expect(report.counts.notVerified).toBe(2);
    expect(report.counts.pass).toBe(0);
    expect(report.results.every((r) => r.status !== "pass")).toBe(true);
    expect(report.results[0]?.title).toContain("Not verified, check the datasheet");
  });

  it("flags 5V into 3.3V logic-level mismatch as fail, and passes when level shifter is present", () => {
    const uno: DesignCheckBomPart = {
      id: "uno",
      sku: "IYU-001",
      name: "Uno R3",
      qty: 1,
      pinData: makePinProfile({ partName: "Uno R3", logicLevelV: 5, operatingVoltageMinV: 5, operatingVoltageMaxV: 5 }),
    };
    const esp: DesignCheckBomPart = {
      id: "esp",
      sku: "IYU-002",
      name: "ESP32",
      qty: 1,
      pinData: makePinProfile({ partName: "ESP32", logicLevelV: 3.3 }),
    };
    const conns: DesignCheckConnection[] = [
      { id: "c1", fromPart: "Uno R3", fromPin: "D2", toPart: "ESP32", toPin: "GPIO4", role: "signal" },
      { id: "c2", fromPart: "Uno R3", fromPin: "5V", toPart: "ESP32", toPin: "5V", role: "power" },
      { id: "c3", fromPart: "Uno R3", fromPin: "GND", toPart: "ESP32", toPin: "GND", role: "ground" },
    ];

    const failReport = runDesignChecks([uno, esp], conns);
    const mismatch = failReport.results.find((r) => r.rule === "logic_level_mismatch");
    expect(mismatch?.status).toBe("fail");
    expect(mismatch?.suggestedFix).toMatch(/level shifter|voltage divider/i);

    const shifter: DesignCheckBomPart = {
      id: "shifter",
      sku: "4ch-logic-level-shifter",
      name: "4ch Logic Level Shifter",
      qty: 1,
      pinData: makePinProfile({ partName: "4ch Logic Level Shifter", componentRole: "other", logicLevelV: null }),
    };
    const passReport = runDesignChecks([uno, esp, shifter], conns);
    const shifted = passReport.results.find((r) => r.rule === "logic_level_mismatch");
    expect(shifted?.status).toBe("pass");
  });

  it("flags pin conflicts and reserved pins", () => {
    const esp: DesignCheckBomPart = {
      id: "esp",
      sku: "ESP32",
      name: "ESP32",
      qty: 1,
      pinData: makePinProfile({ partName: "ESP32" }),
    };
    const conns: DesignCheckConnection[] = [
      { id: "c1", fromPart: "ESP32", fromPin: "GPIO4", toPart: "SensorA", toPin: "IN", role: "signal" },
      { id: "c2", fromPart: "ESP32", fromPin: "GPIO4", toPart: "SensorB", toPin: "IN", role: "signal" },
      { id: "c3", fromPart: "ESP32", fromPin: "GPIO6", toPart: "SensorC", toPin: "IN", role: "signal" },
    ];

    const report = runDesignChecks([esp], conns);
    expect(report.results.some((r) => r.rule === "pin_conflict" && r.status === "fail")).toBe(true);
    expect(report.results.some((r) => r.rule === "reserved_pin" && r.status === "fail")).toBe(true);
  });

  it("flags missing common ground as fail", () => {
    const esp: DesignCheckBomPart = {
      id: "esp",
      sku: "ESP32",
      name: "ESP32",
      qty: 1,
      pinData: makePinProfile({ partName: "ESP32" }),
    };
    const conns: DesignCheckConnection[] = [
      { id: "c1", fromPart: "ESP32", fromPin: "GPIO4", toPart: "LED", toPin: "ANODE", role: "signal" },
    ];

    const report = runDesignChecks([esp], conns);
    expect(report.results.some((r) => r.rule === "missing_ground" && r.status === "fail")).toBe(true);
  });

  it("flags motor connected directly to MCU GPIO pin", () => {
    const esp: DesignCheckBomPart = {
      id: "esp",
      sku: "ESP32",
      name: "ESP32",
      qty: 1,
      pinData: makePinProfile({ partName: "ESP32", componentRole: "mcu" }),
    };
    const motor: DesignCheckBomPart = {
      id: "m1",
      sku: "DC-MOTOR",
      name: "BO Motor",
      qty: 1,
      pinData: makePinProfile({ partName: "BO Motor", componentRole: "motor", maxCurrentMa: 600, logicLevelV: null }),
    };
    const conns: DesignCheckConnection[] = [
      { id: "c1", fromPart: "ESP32", fromPin: "GPIO4", toPart: "BO Motor", toPin: "POS", role: "pwm" },
    ];

    const report = runDesignChecks([esp, motor], conns);
    expect(report.results.some((r) => r.rule === "motor_on_gpio" && r.status === "fail")).toBe(true);
  });

  it("checks over-current, battery runtime estimate, and linear regulator thermal dissipation", () => {
    const battery: DesignCheckBomPart = {
      id: "bat",
      sku: "BAT-1",
      name: "Li-ion 2000mAh",
      qty: 1,
      pinData: makePinProfile({
        partName: "Li-ion 2000mAh",
        componentRole: "battery",
        supplyMaxCurrentMa: 500,
        batteryCapacityMah: 2000,
        typicalCurrentMa: null,
        maxCurrentMa: null,
      }),
    };
    const reg: DesignCheckBomPart = {
      id: "reg",
      sku: "LM7805",
      name: "7805 Regulator",
      qty: 1,
      pinData: makePinProfile({
        partName: "7805 Regulator",
        componentRole: "regulator",
        isRegulatorOrDriver: true,
        operatingVoltageMinV: 7,
        operatingVoltageMaxV: 12,
        outputVoltageV: 5,
        typicalCurrentMa: 400,
        maxCurrentMa: 800,
      }),
    };

    const report = runDesignChecks([battery, reg], []);
    expect(report.results.some((r) => r.rule === "current_budget" && r.status === "fail")).toBe(true);
    const runtime = report.results.find((r) => r.rule === "battery_runtime");
    expect(runtime?.assumptions).toContain("80% usable capacity");
    expect(report.totals.estimatedRuntimeHours).toBe(4); // (2000 * 0.8) / 400 = 4.0h
    const heat = report.results.find((r) => r.rule === "thermal_dissipation");
    expect(heat?.status).toBe("fail"); // (12 - 5) * 0.8A = 5.6W >= 1.5W
  });

  it("rejects non-admin access on /api/admin/pins", async () => {
    const { POST } = await import("@/app/api/admin/pins/route");
    mockRequireAdminUser.mockResolvedValueOnce(null);
    const res = await POST(
      new Request("http://localhost/api/admin/pins", {
        method: "POST",
        body: JSON.stringify({ sku: "X" }),
      })
    );
    expect(res.status).toBe(403);
  });
});
