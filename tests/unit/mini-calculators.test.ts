import { describe, expect, it } from "vitest";
import {
  calcAdcToVolts,
  calcBatteryRuntime,
  calcDriveTorque,
  calcDroneThrustToWeight,
  calcLedResistor,
  calcPwmAverage,
  calcRcTimeConstant,
  calcRegulatorHeat,
  calcTwoLinkArmTorque,
  calcVoltageDivider,
  calcWheelSpeed,
  calcWireVoltageDrop,
} from "@/lib/mini/calculators";

describe("Mini Phase 1: Engineering Calculators", () => {
  it("matches exact worked example: 2200 mAh at 600 mA average", () => {
    const res = calcBatteryRuntime({ capacityMah: 2200, avgCurrentMa: 600, usablePct: 80 });
    expect(res.primaryValue).toBe("2.93 h");
    expect(res.secondary?.[0]?.value).toBe("3.67 h");
  });

  it("matches exact worked example: 2-link arm 100mm/20g each, 100g payload", () => {
    const res = calcTwoLinkArmTorque({
      link1Mm: 100,
      link2Mm: 100,
      mass1G: 20,
      mass2G: 20,
      payloadG: 100,
    });
    expect(res.primaryValue).toContain("0.2354 N·m");
    expect(res.primaryValue).toContain("2.40 kg·cm");
  });

  it("computes drive torque, wheel speed, regulator heat, and wire drop", () => {
    expect(calcDriveTorque({ massKg: 2, wheelRadiusMm: 32, slopeDeg: 0, rollingCoeff: 0.04, safetyFactor: 1.5, motorCount: 2 }).primaryValue).toContain("N·m");
    expect(calcWheelSpeed({ rpm: 300, wheelDiameterMm: 65, gearRatio: 1 }).primaryValue).toContain("m/s");
    expect(calcRegulatorHeat({ vIn: 9, vOut: 5, currentMa: 500 }).primaryValue).toBe("2.00 W");
    expect(calcWireVoltageDrop({ currentA: 2, oneWayLengthM: 1, areaMm2: 0.5 }).primaryValue).toContain("V");
  });

  it("computes drone TWR and electronics formulas accurately", () => {
    expect(calcDroneThrustToWeight({ auwGrams: 1000, motorCount: 4, maxThrustPerMotorG: 750, batteryMah: 2200, hoverCurrentA: 10 }).primaryValue).toBe("3.00 : 1");
    expect(calcLedResistor({ vSupply: 5, vForward: 2, currentMa: 15 }).primaryValue).toBe("200 Ω");
    expect(calcVoltageDivider({ vIn: 5, r1Ohm: 1000, r2Ohm: 2000 }).primaryValue).toBe("3.333 V");
    expect(calcRcTimeConstant({ rOhm: 1000, cUf: 100 }).primaryValue).toBe("100.00 ms");
    expect(calcAdcToVolts({ counts: 1023, bits: 10, vRef: 5 }).primaryValue).toBe("5.0000 V");
    expect(calcPwmAverage({ vHigh: 5, dutyPct: 50 }).primaryValue).toBe("2.500 V");
  });
});
