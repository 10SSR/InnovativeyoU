import { describe, expect, it } from "vitest";
import { AvrSimRunner } from "@/lib/workspace/sim/avr-runner";
import {
  computeHcSr04EchoUs,
  computeServoAngleFromPulseUs,
  SIM_PARTS_CATALOG,
} from "@/lib/workspace/sim/parts-library";
import { simulateRcTransient } from "@/lib/workspace/sim/analog-solver";

// ATmega328P program: LDI R24, 0x20; OUT DDRB, R24; OUT PINB, R24 (toggles PB5/D13); RJMP -2
const BLINK_PB5_HEX = [
  ":0800000080E284B980E283B9FE",
  ":02000800FECFFF",
  ":00000001FF",
].join("\n");

describe("Phase 7: Simulator (avr8js, Parts, Analog RC)", () => {
  it("runs compiled AVR hex and toggles virtual LED pin D13", () => {
    const sim = new AvrSimRunner(BLINK_PB5_HEX);
    sim.stepCycles(4);
    const first = sim.getPinSnapshot().D13;
    sim.stepCycles(3);
    const second = sim.getPinSnapshot().D13;
    expect(first).not.toBe(second);
  });

  it("computes servo angle sweep from PWM pulse width and HC-SR04 echo timing", () => {
    expect(computeServoAngleFromPulseUs(1000)).toBe(0);
    expect(computeServoAngleFromPulseUs(1500)).toBe(90);
    expect(computeServoAngleFromPulseUs(2000)).toBe(180);

    expect(computeHcSr04EchoUs(100)).toBe(5831);
  });

  it("solves RC circuit transient with accurate time constant tau = R * C", () => {
    const r = 1000;
    const c = 10e-6; // tau = 10 ms = 0.01 s
    const res = simulateRcTransient({
      rOhm: r,
      cFarad: c,
      vSource: 5,
      dtSec: 0.0001,
      durationSec: 0.05,
    });
    expect(res.theoreticalTauSec).toBeCloseTo(0.01, 6);
    const relError = Math.abs(res.measuredTauSec - res.theoreticalTauSec) / res.theoreticalTauSec;
    expect(relError).toBeLessThan(0.02);
  });

  it("provides modular virtual parts library", () => {
    expect(SIM_PARTS_CATALOG.length).toBeGreaterThanOrEqual(20);
    expect(SIM_PARTS_CATALOG.some((p) => p.kind === "hc_sr04")).toBe(true);
    expect(SIM_PARTS_CATALOG.some((p) => p.kind === "servo")).toBe(true);
  });
});
