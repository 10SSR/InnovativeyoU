export interface RcSample {
  timeSec: number;
  vCap: number;
  currentMa: number;
}

export interface RcTransientResult {
  samples: RcSample[];
  theoreticalTauSec: number;
  measuredTauSec: number;
}

/**
 * Solves RC charging transient dVc/dt = (Vs - Vc) / (R * C) using trapezoidal (bilinear) integration.
 */
export function simulateRcTransient({
  rOhm,
  cFarad,
  vSource,
  dtSec = 0.0005,
  durationSec = 0.05,
}: {
  rOhm: number;
  cFarad: number;
  vSource: number;
  dtSec?: number;
  durationSec?: number;
}): RcTransientResult {
  const tau = rOhm * cFarad;
  const samples: RcSample[] = [];
  let vCap = 0;
  let measuredTauSec = tau;
  let foundTau = false;
  const targetV = vSource * (1 - Math.exp(-1)); // ~63.212% of Vs

  const steps = Math.max(1, Math.floor(durationSec / dtSec));
  for (let i = 0; i <= steps; i++) {
    const t = i * dtSec;
    const iMa = ((vSource - vCap) / rOhm) * 1000;
    samples.push({ timeSec: Number(t.toFixed(6)), vCap: Number(vCap.toFixed(4)), currentMa: Number(iMa.toFixed(4)) });

    if (!foundTau && vCap >= targetV) {
      measuredTauSec = t;
      foundTau = true;
    }

    // Trapezoidal step for unconditional stability
    const k = dtSec / (2 * tau);
    vCap = (vCap * (1 - k) + 2 * k * vSource) / (1 + k);
  }

  return {
    samples,
    theoreticalTauSec: tau,
    measuredTauSec,
  };
}
