import { describe, expect, it } from "vitest";
import { solvePlanarArm, solveTwoLinkIK } from "@/lib/mini/arm-lab";
import { computeStrengthCheck } from "@/lib/mini/strength";

describe("Mini Phases 6 & 7: Arm Lab & Strength Check", () => {
  it("Arm Lab matches exact 2-link shoulder torque (~2.40 kg·cm)", () => {
    const solved = solvePlanarArm(
      [
        { lengthMm: 100, massG: 20, angleDeg: 0, servoKey: "mg996r" },
        { lengthMm: 100, massG: 20, angleDeg: 0, servoKey: "sg90" },
      ],
      100
    );
    expect(solved.joints[0]?.torqueNm).toBeCloseTo(0.2354, 3);
    expect(solved.joints[0]?.torqueKgCm).toBeCloseTo(2.4, 1);

    const ik = solveTwoLinkIK(100, 100, 140, 80);
    expect(ik.reachable).toBe(true);
    expect(solveTwoLinkIK(100, 100, 500, 0).reachable).toBe(false);
  });

  it("Strength Check matches textbook cantilever beam deflection & stress", () => {
    // Steel cantilever: F=100N, L=100mm, b=10mm, h=10mm, E=200 GPa
    // I = 10*1000/12 = 833.333 mm^4, sigma = 100*100*5/833.333 = 60 MPa, delta = 100*1e6/(3*200000*833.333) = 0.2 mm
    const res = computeStrengthCheck({
      shape: "cantilever",
      loadN: 100,
      lengthMm: 100,
      widthMm: 10,
      heightMm: 10,
      torqueNm: 0,
      yieldMpa: 250,
      modulusGpa: 200,
      shearMpa: 145,
      layerKnockdown: 1.0,
    });
    expect(res.maxStressMpa).toBeCloseTo(60, 1);
    expect(res.deflectionMm).toBeCloseTo(0.2, 2);
    expect(res.safetyFactor).toBeCloseTo(4.17, 1);
    expect(res.status).toBe("PASS");
  });
});
