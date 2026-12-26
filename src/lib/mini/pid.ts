export type PidPlantKey =
  | "dc_speed"
  | "dc_position"
  | "line_follower"
  | "balancer"
  | "temperature";

export type SetpointWave = "step" | "ramp" | "square";

export interface PidConfig {
  plant: PidPlantKey;
  kp: number;
  ki: number;
  kd: number;
  setpoint: number;
  wave: SetpointWave;
  durationS: number;
  dtS: number;
  antiWindup: boolean;
  saturation: boolean;
  maxOutput: number;
  noise: boolean;
  disturbanceAtS: number | null;
}

export interface PidSample {
  t: number;
  sp: number;
  y: number;
  u: number;
}

export interface PidMetrics {
  riseTimeS: number | null;
  overshootPct: number | null;
  settlingTimeS: number | null;
  steadyStateError: number;
}

export interface PidSimResult {
  samples: PidSample[];
  metrics: PidMetrics;
}

export const PID_PLANTS: Array<{ key: PidPlantKey; name: string; unit: string; description: string }> = [
  { key: "dc_speed", name: "DC motor speed", unit: "RPM", description: "First-order lag with inertia & damping." },
  { key: "dc_position", name: "DC motor position", unit: "deg", description: "Second-order inertia + damping servo axis." },
  { key: "line_follower", name: "Line follower (lateral)", unit: "mm", description: "Steering error dynamics with heading lag." },
  { key: "balancer", name: "Self-balancing robot", unit: "deg", description: "Linearised inverted pendulum model." },
  { key: "temperature", name: "Temperature control", unit: "°C", description: "Slow first-order thermal lag." },
];

export function setpointAt(cfg: PidConfig, t: number): number {
  if (cfg.wave === "ramp") return Math.min(cfg.setpoint, (cfg.setpoint * t) / Math.max(0.5, cfg.durationS * 0.5));
  if (cfg.wave === "square") {
    const period = Math.max(1, cfg.durationS / 2);
    return Math.floor(t / period) % 2 === 0 ? cfg.setpoint : cfg.setpoint * 0.25;
  }
  return t >= 0.05 ? cfg.setpoint : 0;
}

// Deterministic pseudo-noise so simulations are reproducible
function detNoise(step: number): number {
  const s = Math.sin(step * 12.9898) * 43758.5453;
  return (s - Math.floor(s) - 0.5) * 2;
}

export function simulatePid(cfg: PidConfig): PidSimResult {
  const dt = Math.max(0.002, Math.min(0.05, cfg.dtS));
  const steps = Math.min(2500, Math.floor(cfg.durationS / dt));
  const samples: PidSample[] = [];

  let y = 0;
  let v = 0;
  let integral = 0;
  let prevErr = 0;
  const maxU = Math.max(0.1, cfg.maxOutput);

  for (let i = 0; i <= steps; i++) {
    const t = Number((i * dt).toFixed(4));
    const sp = setpointAt(cfg, t);
    const measured = y + (cfg.noise ? detNoise(i) * (cfg.setpoint * 0.015) : 0);
    const err = sp - measured;

    const pTerm = cfg.kp * err;
    const dTerm = i === 0 ? 0 : cfg.kd * ((err - prevErr) / dt);
    const candidateIntegral = integral + err * dt;
    const uRaw = pTerm + cfg.ki * candidateIntegral + dTerm;
    let u = uRaw;

    if (cfg.saturation) {
      u = Math.max(-maxU, Math.min(maxU, uRaw));
      if (!cfg.antiWindup || u === uRaw) {
        integral = candidateIntegral;
      }
    } else {
      integral = candidateIntegral;
    }

    const dist =
      cfg.disturbanceAtS !== null && t >= cfg.disturbanceAtS && t <= cfg.disturbanceAtS + 0.2
        ? -cfg.setpoint * 0.35
        : 0;

    // Plant dynamics
    if (cfg.plant === "dc_speed") {
      const tau = 0.35;
      const dy = (u + dist - y) / tau;
      y += dy * dt;
    } else if (cfg.plant === "temperature") {
      const tau = 1.6;
      const dy = (u + dist - y) / tau;
      y += dy * dt;
    } else if (cfg.plant === "dc_position" || cfg.plant === "line_follower") {
      const wn = 2.5;
      const zeta = 0.45;
      const a = wn * wn * (u + dist) - 2 * zeta * wn * v - wn * wn * y * 0.1;
      v += a * dt;
      y += v * dt;
    } else {
      // Linearised inverted pendulum (mildly unstable without feedback)
      const a = 4.5 * y - 6.0 * v * 0.2 + u + dist;
      v += a * dt;
      y += v * dt;
      y = Math.max(-cfg.setpoint * 5 - 10, Math.min(cfg.setpoint * 5 + 10, y));
    }

    prevErr = err;
    samples.push({ t, sp, y, u });
  }

  return { samples, metrics: computeStepMetrics(samples, cfg.setpoint) };
}

export function computeStepMetrics(samples: PidSample[], target: number): PidMetrics {
  if (samples.length < 2 || Math.abs(target) < 1e-6) {
    return { riseTimeS: null, overshootPct: null, settlingTimeS: null, steadyStateError: 0 };
  }
  const y10 = target * 0.1;
  const y90 = target * 0.9;
  let t10: number | null = null;
  let t90: number | null = null;
  let peak = -Infinity;

  for (const s of samples) {
    if (t10 === null && s.y >= y10) t10 = s.t;
    if (t90 === null && s.y >= y90) t90 = s.t;
    if (s.y > peak) peak = s.y;
  }

  const riseTimeS = t10 !== null && t90 !== null ? Number((t90 - t10).toFixed(3)) : null;
  const overshootPct =
    peak > target ? Number((((peak - target) / Math.abs(target)) * 100).toFixed(1)) : 0;

  const band = Math.abs(target) * 0.02;
  let settlingTimeS: number | null = null;
  for (let i = samples.length - 1; i >= 0; i--) {
    if (Math.abs(samples[i]!.y - target) > band) {
      settlingTimeS = i < samples.length - 1 ? samples[i + 1]!.t : null;
      break;
    }
  }
  const steadyStateError = Number((target - samples[samples.length - 1]!.y).toFixed(3));
  return { riseTimeS, overshootPct, settlingTimeS, steadyStateError };
}

export function generatePidCode(cfg: PidConfig, lang: "arduino" | "micropython"): string {
  if (lang === "micropython") {
    return `# Starter PID loop (${cfg.plant}) — Ideal model, re-tune on real hardware
kp = ${cfg.kp}
ki = ${cfg.ki}
kd = ${cfg.kd}
integral = 0.0
prev_err = 0.0

def compute_pid(setpoint, measured, dt):
    global integral, prev_err
    err = setpoint - measured
    integral += err * dt
    deriv = (err - prev_err) / max(dt, 1e-4)
    prev_err = err
    out = kp * err + ki * integral + kd * deriv
    return max(${-cfg.maxOutput}, min(${cfg.maxOutput}, out))
`;
  }
  return `// Starter PID loop (${cfg.plant}) — Ideal model, re-tune on real hardware
const float KP = ${cfg.kp}f;
const float KI = ${cfg.ki}f;
const float KD = ${cfg.kd}f;
float pidIntegral = 0.0f;
float pidPrevErr = 0.0f;

float computePid(float setpoint, float measured, float dt) {
  float err = setpoint - measured;
  pidIntegral += err * dt;
  float deriv = (err - pidPrevErr) / (dt > 0.0001f ? dt : 0.0001f);
  pidPrevErr = err;
  float out = KP * err + KI * pidIntegral + KD * deriv;
  if (out > ${cfg.maxOutput}f) out = ${cfg.maxOutput}f;
  if (out < ${-cfg.maxOutput}f) out = ${-cfg.maxOutput}f;
  return out;
}
`;
}
