import { describe, expect, it } from "vitest";
import { generatePidCode, simulatePid } from "@/lib/mini/pid";

describe("Mini Phase 2: PID Lab", () => {
  it("tracks step setpoint accurately with well-tuned gains on DC speed plant", () => {
    const res = simulatePid({
      plant: "dc_speed",
      kp: 1.8,
      ki: 2.2,
      kd: 0.05,
      setpoint: 100,
      wave: "step",
      durationS: 5,
      dtS: 0.01,
      antiWindup: true,
      saturation: true,
      maxOutput: 150,
      noise: false,
      disturbanceAtS: null,
    });
    expect(res.samples.length).toBeGreaterThan(100);
    expect(Math.abs(res.metrics.steadyStateError)).toBeLessThan(2);
    expect(res.metrics.riseTimeS).not.toBeNull();
  });

  it("is deterministic for identical parameters", () => {
    const cfg = {
      plant: "dc_position" as const,
      kp: 2,
      ki: 0.5,
      kd: 0.2,
      setpoint: 90,
      wave: "step" as const,
      durationS: 4,
      dtS: 0.02,
      antiWindup: true,
      saturation: true,
      maxOutput: 150,
      noise: true,
      disturbanceAtS: 2,
    };
    expect(simulatePid(cfg).metrics).toEqual(simulatePid(cfg).metrics);
  });

  it("generates Arduino C++ and MicroPython snippets containing user gains", () => {
    const cfg = {
      plant: "temperature" as const,
      kp: 3.1,
      ki: 0.4,
      kd: 0.25,
      setpoint: 60,
      wave: "step" as const,
      durationS: 10,
      dtS: 0.02,
      antiWindup: true,
      saturation: true,
      maxOutput: 100,
      noise: false,
      disturbanceAtS: null,
    };
    expect(generatePidCode(cfg, "arduino")).toContain("3.1f");
    expect(generatePidCode(cfg, "micropython")).toContain("kp = 3.1");
  });
});
