export const G = 9.80665;
export const KG_CM_PER_NM = 100 / G; // ~10.19716

export type CalcCategory =
  | "Motors and Drive"
  | "Power and Battery"
  | "Wiring and Protection"
  | "Drone"
  | "Mechanical"
  | "Electronics";

export interface CalcResult {
  primaryLabel: string;
  primaryValue: string;
  secondary?: Array<{ label: string; value: string }>;
  formula: string;
  assumptions: string[];
  meaning: string;
  warning?: string | null;
}

// 1. Motors & Drive
export function calcDriveTorque(input: {
  massKg: number;
  wheelRadiusMm: number;
  slopeDeg: number;
  rollingCoeff: number;
  safetyFactor: number;
  motorCount?: number;
}): CalcResult {
  const r = Math.max(0.001, input.wheelRadiusMm / 1000);
  const rad = (input.slopeDeg * Math.PI) / 180;
  const fGravity = input.massKg * G * Math.sin(rad);
  const fRoll = input.massKg * G * Math.cos(rad) * input.rollingCoeff;
  const totalForceN = fGravity + fRoll;
  const totalTorqueNm = totalForceN * r * input.safetyFactor;
  const motors = Math.max(1, Math.round(input.motorCount ?? 2));
  const perMotorNm = totalTorqueNm / motors;
  const perMotorKgCm = perMotorNm * KG_CM_PER_NM;

  return {
    primaryLabel: `Torque per motor (${motors} drive motors)`,
    primaryValue: `${perMotorNm.toFixed(3)} N·m (≈ ${perMotorKgCm.toFixed(2)} kg·cm)`,
    secondary: [
      { label: "Total required torque", value: `${totalTorqueNm.toFixed(3)} N·m` },
      { label: "Total wheel force", value: `${totalForceN.toFixed(2)} N` },
    ],
    formula: "τ = m·g·(sin θ + μ·cos θ)·r·SF / n",
    assumptions: ["Constant speed (no acceleration spike)", "Equal load sharing across drive motors", `g = ${G} m/s²`],
    meaning: "Choose motors whose continuous (not stall) torque meets or exceeds this estimate.",
    warning: input.slopeDeg > 45 ? "Slope > 45°: verify tire grip and traction limits." : null,
  };
}

export function calcWheelSpeed(input: { rpm: number; wheelDiameterMm: number; gearRatio: number }): CalcResult {
  const outRpm = input.rpm / Math.max(0.01, input.gearRatio);
  const circM = (Math.PI * input.wheelDiameterMm) / 1000;
  const speedMS = (outRpm * circM) / 60;
  return {
    primaryLabel: "Linear wheel speed",
    primaryValue: `${speedMS.toFixed(2)} m/s (≈ ${(speedMS * 3.6).toFixed(2)} km/h)`,
    secondary: [{ label: "Output shaft speed", value: `${outRpm.toFixed(1)} RPM` }],
    formula: "v = (RPM / ratio) × π × D / 60",
    assumptions: ["No wheel slip", "No-load / rated RPM entered by user"],
    meaning: "Expected top ground speed when the wheel rolls without slipping.",
    warning: input.gearRatio <= 0 ? "Gear ratio must be positive." : null,
  };
}

// 2. Power & Battery
export function calcBatteryRuntime(input: {
  capacityMah: number;
  avgCurrentMa: number;
  usablePct: number;
}): CalcResult {
  const safeCurrent = Math.max(0.01, input.avgCurrentMa);
  const idealHours = input.capacityMah / safeCurrent;
  const usableHours = idealHours * (Math.min(100, Math.max(1, input.usablePct)) / 100);
  return {
    primaryLabel: `Estimated runtime (${input.usablePct}% usable)`,
    primaryValue: `${usableHours.toFixed(2)} h`,
    secondary: [
      { label: "Ideal runtime (100%)", value: `${idealHours.toFixed(2)} h` },
      { label: "Minutes (usable)", value: `${Math.round(usableHours * 60)} min` },
    ],
    formula: "t = (Capacity_mAh / AvgCurrent_mA) × (usable% / 100)",
    assumptions: ["Steady average current draw", "Cell voltage sag and converter losses folded into usable%"],
    meaning: "Use 70–80% usable for Li-ion/LiPo packs to avoid over-discharge.",
    warning: input.avgCurrentMa > input.capacityMah * 2 ? "Discharge rate > 2C — check your battery's max C rating." : null,
  };
}

export function calcRegulatorHeat(input: { vIn: number; vOut: number; currentMa: number }): CalcResult {
  const drop = Math.max(0, input.vIn - input.vOut);
  const powerW = drop * (input.currentMa / 1000);
  return {
    primaryLabel: "Linear regulator power dissipated",
    primaryValue: `${powerW.toFixed(2)} W`,
    secondary: [{ label: "Efficiency (ideal linear)", value: `${input.vIn > 0 ? ((input.vOut / input.vIn) * 100).toFixed(0) : 0}%` }],
    formula: "P = (V_in − V_out) × I",
    assumptions: ["Linear regulator (e.g. LM7805 / AMS1117)", "Ignores quiescent current"],
    meaning: "All excess voltage × current turns directly into heat.",
    warning: powerW > 1.0 ? "Over 1 W dissipated — add a heatsink or switch to a buck converter!" : null,
  };
}

// 3. Wiring & Protection
export function calcWireVoltageDrop(input: {
  currentA: number;
  oneWayLengthM: number;
  areaMm2: number;
}): CalcResult {
  // Typical annealed copper resistivity at 20°C (Ω·mm²/m) — typical value
  const rho = 0.01724;
  const roundTripM = input.oneWayLengthM * 2;
  const resistanceOhm = (rho * roundTripM) / Math.max(0.01, input.areaMm2);
  const vDrop = input.currentA * resistanceOhm;
  const lossW = input.currentA * input.currentA * resistanceOhm;
  const recFuseA = Math.ceil(input.currentA * 1.25 * 10) / 10;
  return {
    primaryLabel: "Round-trip voltage drop",
    primaryValue: `${vDrop.toFixed(3)} V`,
    secondary: [
      { label: "Wire loop resistance", value: `${resistanceOhm.toFixed(3)} Ω` },
      { label: "Wire heat loss", value: `${lossW.toFixed(2)} W` },
      { label: "Suggested fuse (1.25×)", value: `${recFuseA} A` },
    ],
    formula: "V_drop = I × (ρ × 2L / A), ρ ≈ 0.01724 Ω·mm²/m",
    assumptions: ["Copper wire at ~20°C (typical value, check cable datasheet)", "Round-trip (positive + ground)"],
    meaning: "Keep voltage drop under ~3–5% of your supply voltage to avoid brownouts.",
    warning: vDrop > 0.5 ? "Voltage drop > 0.5 V — consider thicker wire or shorter runs." : null,
  };
}

// 4. Drone
export function calcDroneThrustToWeight(input: {
  auwGrams: number;
  motorCount: number;
  maxThrustPerMotorG: number;
  batteryMah: number;
  hoverCurrentA: number;
}): CalcResult {
  const totalThrust = input.motorCount * input.maxThrustPerMotorG;
  const ratio = totalThrust / Math.max(1, input.auwGrams);
  const hoverHours = (input.batteryMah / 1000 / Math.max(0.1, input.hoverCurrentA)) * 0.8;
  return {
    primaryLabel: "Thrust-to-weight ratio",
    primaryValue: `${ratio.toFixed(2)} : 1`,
    secondary: [
      { label: "Total max thrust", value: `${Math.round(totalThrust)} g` },
      { label: "Rough hover time (80% pack)", value: `${(hoverHours * 60).toFixed(1)} min` },
    ],
    formula: "TWR = (N × T_motor) / AUW",
    assumptions: ["User-entered static bench thrust", "80% usable battery capacity"],
    meaning: "2:1 is minimal hover; 3:1–4:1 gives responsive control headroom.",
    warning: ratio < 1.8 ? "TWR < 1.8:1 — aircraft may struggle to lift off or recover." : null,
  };
}

// 5. Mechanical (2-link planar arm torque exact worked example!)
export function calcTwoLinkArmTorque(input: {
  link1Mm: number;
  link2Mm: number;
  mass1G: number;
  mass2G: number;
  payloadG: number;
}): CalcResult {
  const l1 = input.link1Mm / 1000;
  const l2 = input.link2Mm / 1000;
  const m1 = input.mass1G / 1000;
  const m2 = input.mass2G / 1000;
  const mp = input.payloadG / 1000;

  // Center of mass of uniform links at half their length
  const tauNm = G * (m1 * (l1 / 2) + m2 * (l1 + l2 / 2) + mp * (l1 + l2));
  const tauKgCm = tauNm * KG_CM_PER_NM;
  return {
    primaryLabel: "Shoulder holding torque (horizontal)",
    primaryValue: `${tauNm.toFixed(4)} N·m (≈ ${tauKgCm.toFixed(2)} kg·cm)`,
    secondary: [{ label: "Total reach", value: `${(input.link1Mm + input.link2Mm).toFixed(0)} mm` }],
    formula: "τ = g × [m₁(L₁/2) + m₂(L₁ + L₂/2) + m_p(L₁ + L₂)]",
    assumptions: ["Uniform rigid links at full horizontal extension", "Static holding torque (add 1.5–2× SF for motion)", `g = ${G} m/s²`],
    meaning: "Worst-case gravity torque at the shoulder joint when extended flat.",
  };
}

// 6. Electronics
export function calcLedResistor(input: { vSupply: number; vForward: number; currentMa: number }): CalcResult {
  const drop = input.vSupply - input.vForward;
  if (drop <= 0) {
    return {
      primaryLabel: "Series resistor",
      primaryValue: "Supply too low",
      formula: "R = (V_s − V_f) / I",
      assumptions: ["Constant LED forward voltage drop"],
      meaning: "Supply voltage must exceed the LED forward voltage.",
      warning: "V_supply must be greater than V_forward.",
    };
  }
  const rOhm = drop / Math.max(0.0001, input.currentMa / 1000);
  const pW = drop * (input.currentMa / 1000);
  return {
    primaryLabel: "Minimum series resistor",
    primaryValue: `${Math.ceil(rOhm)} Ω`,
    secondary: [{ label: "Resistor power", value: `${(pW * 1000).toFixed(1)} mW` }],
    formula: "R = (V_s − V_f) / I",
    assumptions: ["Typical LED forward voltage (check LED datasheet)"],
    meaning: "Pick the next standard E24 resistor value equal to or higher than this result.",
    warning: pW > 0.25 ? "Power > 250 mW — use a 0.5 W or higher resistor." : null,
  };
}

export function calcVoltageDivider(input: { vIn: number; r1Ohm: number; r2Ohm: number }): CalcResult {
  const total = Math.max(0.0001, input.r1Ohm + input.r2Ohm);
  const vOut = (input.vIn * input.r2Ohm) / total;
  const iMa = (input.vIn / total) * 1000;
  return {
    primaryLabel: "Output voltage (V_out)",
    primaryValue: `${vOut.toFixed(3)} V`,
    secondary: [{ label: "Divider current", value: `${iMa.toFixed(2)} mA` }],
    formula: "V_out = V_in × R2 / (R1 + R2)",
    assumptions: ["Unloaded output (high-impedance ADC/input)"],
    meaning: "Useful for level shifting 5 V signals down to 3.3 V or reading higher voltages.",
    warning: vOut > 3.35 && input.vIn > 3.5 ? "Check if your MCU pin is 3.3 V-only before connecting." : null,
  };
}

export function calcRcTimeConstant(input: { rOhm: number; cUf: number }): CalcResult {
  const tauS = input.rOhm * (input.cUf / 1_000_000);
  const fcHz = tauS > 0 ? 1 / (2 * Math.PI * tauS) : 0;
  return {
    primaryLabel: "Time constant (τ = RC)",
    primaryValue: tauS < 1 ? `${(tauS * 1000).toFixed(2)} ms` : `${tauS.toFixed(3)} s`,
    secondary: [
      { label: "99% charged (~5τ)", value: tauS * 5 < 1 ? `${(tauS * 5000).toFixed(1)} ms` : `${(tauS * 5).toFixed(2)} s` },
      { label: "Cutoff freq (−3 dB)", value: `${fcHz.toFixed(2)} Hz` },
    ],
    formula: "τ = R × C,  f_c = 1 / (2πRC)",
    assumptions: ["Ideal resistor and capacitor"],
    meaning: "Reaches ~63.2% of final voltage after 1τ and ~99.3% after 5τ.",
  };
}

export function calcAdcToVolts(input: { counts: number; bits: number; vRef: number }): CalcResult {
  const maxCounts = Math.pow(2, Math.max(1, input.bits)) - 1;
  const volts = (input.counts / maxCounts) * input.vRef;
  return {
    primaryLabel: "Measured voltage",
    primaryValue: `${volts.toFixed(4)} V`,
    secondary: [{ label: "Step size (1 LSB)", value: `${((input.vRef / maxCounts) * 1000).toFixed(2)} mV` }],
    formula: "V = counts × V_ref / (2^bits − 1)",
    assumptions: ["Ideal linear ADC with entered V_ref"],
    meaning: `For a ${input.bits}-bit ADC, counts range from 0 to ${maxCounts}.`,
  };
}

export function calcPwmAverage(input: { vHigh: number; dutyPct: number }): CalcResult {
  const clamped = Math.min(100, Math.max(0, input.dutyPct));
  const avg = (input.vHigh * clamped) / 100;
  return {
    primaryLabel: "Average voltage",
    primaryValue: `${avg.toFixed(3)} V`,
    formula: "V_avg = V_high × (duty% / 100)",
    assumptions: ["Ideal square wave switching between 0 V and V_high"],
    meaning: "Effective DC average seen by an RC filter or slow actuator.",
  };
}
