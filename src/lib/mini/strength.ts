export type StrengthShape = "cantilever" | "simply_supported" | "rod_torsion" | "bolt_shear";

export interface StrengthInput {
  shape: StrengthShape;
  loadN: number;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
  torqueNm: number;
  yieldMpa: number;
  modulusGpa: number;
  shearMpa: number;
  layerKnockdown: number;
}

export interface StrengthResult {
  maxStressMpa: number;
  deflectionMm: number | null;
  safetyFactor: number;
  status: "PASS" | "WARN" | "FAIL";
  formula: string;
}

export function computeStrengthCheck(input: StrengthInput): StrengthResult {
  const L = Math.max(1, input.lengthMm);
  const b = Math.max(0.5, input.widthMm);
  const h = Math.max(0.5, input.heightMm);
  const E = Math.max(1, input.modulusGpa * 1000); // MPa (N/mm²)
  const kd = Math.max(0.1, Math.min(1.0, input.layerKnockdown));
  const effYield = input.yieldMpa * kd;
  const effShear = input.shearMpa * kd;

  if (input.shape === "cantilever") {
    const I = (b * Math.pow(h, 3)) / 12;
    const M = input.loadN * L;
    const sigma = (M * (h / 2)) / I;
    const delta = (input.loadN * Math.pow(L, 3)) / (3 * E * I);
    const sf = sigma > 0 ? effYield / sigma : 99;
    return {
      maxStressMpa: Number(sigma.toFixed(2)),
      deflectionMm: Number(delta.toFixed(3)),
      safetyFactor: Number(sf.toFixed(2)),
      status: sf >= 2 ? "PASS" : sf >= 1.2 ? "WARN" : "FAIL",
      formula: "σ = F·L·(h/2)/I,  δ = F·L³/(3·E·I),  I = b·h³/12",
    };
  }

  if (input.shape === "simply_supported") {
    const I = (b * Math.pow(h, 3)) / 12;
    const M = (input.loadN * L) / 4;
    const sigma = (M * (h / 2)) / I;
    const delta = (input.loadN * Math.pow(L, 3)) / (48 * E * I);
    const sf = sigma > 0 ? effYield / sigma : 99;
    return {
      maxStressMpa: Number(sigma.toFixed(2)),
      deflectionMm: Number(delta.toFixed(3)),
      safetyFactor: Number(sf.toFixed(2)),
      status: sf >= 2 ? "PASS" : sf >= 1.2 ? "WARN" : "FAIL",
      formula: "σ = (F·L/4)·(h/2)/I,  δ = F·L³/(48·E·I)",
    };
  }

  if (input.shape === "rod_torsion") {
    const d = b;
    const T = input.torqueNm * 1000; // N·mm
    const J = (Math.PI * Math.pow(d, 4)) / 32;
    const tau = (T * (d / 2)) / J;
    const sf = tau > 0 ? effShear / tau : 99;
    return {
      maxStressMpa: Number(tau.toFixed(2)),
      deflectionMm: null,
      safetyFactor: Number(sf.toFixed(2)),
      status: sf >= 2 ? "PASS" : sf >= 1.2 ? "WARN" : "FAIL",
      formula: "τ = T·(d/2)/J,  J = π·d⁴/32",
    };
  }

  // Bolt in single shear
  const area = (Math.PI * b * b) / 4;
  const tau = input.loadN / area;
  const sf = tau > 0 ? effShear / tau : 99;
  return {
    maxStressMpa: Number(tau.toFixed(2)),
    deflectionMm: null,
    safetyFactor: Number(sf.toFixed(2)),
    status: sf >= 2 ? "PASS" : sf >= 1.2 ? "WARN" : "FAIL",
    formula: "τ = F / (π·d²/4)",
  };
}
