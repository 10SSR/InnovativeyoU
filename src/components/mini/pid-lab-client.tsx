"use client";

import { useMemo, useState } from "react";
import { RotateCcw, Zap } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";
import {
  generatePidCode,
  PID_PLANTS,
  simulatePid,
  type PidConfig,
  type PidPlantKey,
  type SetpointWave,
} from "@/lib/mini/pid";

const DEFAULT_CFG: PidConfig = {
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
};

export function PidLabClient() {
  const [cfg, setCfg] = useState<PidConfig>(DEFAULT_CFG);
  const [codeLang, setCodeLang] = useState<"arduino" | "micropython">("arduino");

  const sim = useMemo(() => simulatePid(cfg), [cfg]);
  const code = useMemo(() => generatePidCode(cfg, codeLang), [cfg, codeLang]);

  const svgPoints = useMemo(() => {
    const w = 720;
    const h = 260;
    const pad = 28;
    const maxY = Math.max(
      cfg.setpoint * 1.4,
      ...sim.samples.map((s) => Math.max(Math.abs(s.y), Math.abs(s.sp))),
      1
    );
    const toX = (t: number) => pad + (t / cfg.durationS) * (w - pad * 2);
    const toY = (val: number) => h - pad - (Math.max(-maxY * 0.15, Math.min(maxY, val)) / (maxY * 1.15)) * (h - pad * 2);

    const spLine = sim.samples.map((s) => `${toX(s.t).toFixed(1)},${toY(s.sp).toFixed(1)}`).join(" ");
    const yLine = sim.samples.map((s) => `${toX(s.t).toFixed(1)},${toY(s.y).toFixed(1)}`).join(" ");
    return { w, h, spLine, yLine };
  }, [cfg.durationS, cfg.setpoint, sim.samples]);

  const leftPanel = (
    <div className="rounded-2xl border border-border bg-surface p-3 space-y-2 text-xs">
      <div className="px-2 text-[10px] font-semibold uppercase tracking-wide text-muted">Plants</div>
      {PID_PLANTS.map((p) => (
        <button
          key={p.key}
          type="button"
          data-testid={`mini-pid-plant-${p.key}`}
          onClick={() => setCfg({ ...cfg, plant: p.key as PidPlantKey, disturbanceAtS: null })}
          className={`w-full rounded-xl p-2.5 text-left border transition-colors ${
            cfg.plant === p.key ? "border-primary bg-primary/15" : "border-transparent hover:bg-muted/10"
          }`}
        >
          <div className="font-semibold">{p.name}</div>
          <div className="text-[11px] text-muted">{p.description}</div>
        </button>
      ))}

      <div className="border-t border-border pt-2 px-1 space-y-1.5">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted">Presets (DC Speed)</div>
        <button
          type="button"
          data-testid="mini-pid-preset-slow"
          onClick={() => setCfg({ ...cfg, plant: "dc_speed", kp: 0.4, ki: 0.3, kd: 0 })}
          className="w-full rounded-lg border border-border px-2.5 py-1 text-left hover:bg-muted/10"
        >
          Too slow
        </button>
        <button
          type="button"
          data-testid="mini-pid-preset-osc"
          onClick={() => setCfg({ ...cfg, plant: "dc_speed", kp: 6.0, ki: 12.0, kd: 0 })}
          className="w-full rounded-lg border border-border px-2.5 py-1 text-left hover:bg-muted/10"
        >
          Oscillating
        </button>
        <button
          type="button"
          data-testid="mini-pid-preset-tuned"
          onClick={() => setCfg({ ...cfg, plant: "dc_speed", kp: 1.8, ki: 2.2, kd: 0.05 })}
          className="w-full rounded-lg border border-border px-2.5 py-1 text-left hover:bg-muted/10"
        >
          Well tuned
        </button>
      </div>
    </div>
  );

  const rightPanel = (
    <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
      <div className="font-semibold">Controller Gains</div>
      {(["kp", "ki", "kd"] as const).map((k) => (
        <label key={k} className="block space-y-1">
          <div className="flex justify-between font-mono">
            <span className="uppercase">{k}</span>
            <span>{cfg[k]}</span>
          </div>
          <input
            type="range"
            data-testid={`mini-pid-slider-${k}`}
            min={0}
            max={k === "kd" ? 2 : 15}
            step={k === "kd" ? 0.01 : 0.1}
            value={cfg[k]}
            onChange={(e) => setCfg({ ...cfg, [k]: Number(e.target.value) })}
            className="w-full"
          />
        </label>
      ))}

      <label className="block space-y-1 pt-2 border-t border-border">
        <span className="text-muted">Setpoint waveform</span>
        <select
          data-testid="mini-pid-wave"
          value={cfg.wave}
          onChange={(e) => setCfg({ ...cfg, wave: e.target.value as SetpointWave })}
          className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
        >
          <option value="step">Step</option>
          <option value="ramp">Ramp</option>
          <option value="square">Square wave</option>
        </select>
      </label>

      <div className="space-y-1.5 pt-2 border-t border-border">
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={cfg.antiWindup} onChange={(e) => setCfg({ ...cfg, antiWindup: e.target.checked })} />
          Anti-windup
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={cfg.saturation} onChange={(e) => setCfg({ ...cfg, saturation: e.target.checked })} />
          Actuator saturation (±{cfg.maxOutput})
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={cfg.noise} onChange={(e) => setCfg({ ...cfg, noise: e.target.checked })} />
          Sensor noise
        </label>
      </div>

      <div className="flex gap-2 pt-2">
        <button
          type="button"
          data-testid="mini-pid-disturbance"
          onClick={() => setCfg({ ...cfg, disturbanceAtS: cfg.durationS * 0.5 })}
          className="flex-1 inline-flex items-center justify-center gap-1 rounded-full border border-border py-1.5 hover:bg-muted/10"
        >
          <Zap className="h-3 w-3" /> Bump
        </button>
        <button
          type="button"
          data-testid="mini-pid-reset"
          onClick={() => setCfg(DEFAULT_CFG)}
          className="flex-1 inline-flex items-center justify-center gap-1 rounded-full border border-border py-1.5 hover:bg-muted/10"
        >
          <RotateCcw className="h-3 w-3" /> Reset
        </button>
      </div>
    </div>
  );

  const bottomPanel = (
    <div className="rounded-2xl border border-border bg-surface p-4 space-y-2 text-xs">
      <div className="flex items-center justify-between">
        <span className="font-semibold">Starter PID Code</span>
        <div className="flex gap-1">
          <button
            type="button"
            onClick={() => setCodeLang("arduino")}
            className={`rounded-full px-3 py-1 border ${codeLang === "arduino" ? "border-primary bg-primary/15" : "border-border text-muted"}`}
          >
            Arduino C++
          </button>
          <button
            type="button"
            onClick={() => setCodeLang("micropython")}
            className={`rounded-full px-3 py-1 border ${codeLang === "micropython" ? "border-primary bg-primary/15" : "border-border text-muted"}`}
          >
            MicroPython
          </button>
        </div>
      </div>
      <pre className="overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px]">
        {code}
      </pre>
    </div>
  );

  return (
    <MiniToolFrame
      toolKey="pid-lab"
      title="PID Lab"
      honestNote="Ideal model. Real robots need re-tuning."
      mobileSupport="Works on phone"
      leftPanel={leftPanel}
      rightPanel={rightPanel}
      bottomPanel={bottomPanel}
      howItWorks={[
        "Simulates closed-loop PID control with a fixed-step Euler integrator directly in your browser.",
        "Computes rise time (10%–90%), overshoot, settling time (2% band), and steady-state error from the curve.",
      ]}
      whatItCantDo={[
        "Does not model real gearbox backlash, battery voltage sag, or sensor latency.",
        "Use generated gains only as a starting point before tuning on real hardware (e.g., Ziegler-Nichols).",
      ]}
    >
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs" data-testid="mini-pid-metrics">
          <div className="rounded-xl border border-border bg-background p-3">
            <div className="text-muted">Rise time (10–90%)</div>
            <div className="font-mono font-bold text-base">
              {sim.metrics.riseTimeS !== null ? `${sim.metrics.riseTimeS} s` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <div className="text-muted">Overshoot</div>
            <div className="font-mono font-bold text-base">
              {sim.metrics.overshootPct !== null ? `${sim.metrics.overshootPct}%` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <div className="text-muted">Settling (2%)</div>
            <div className="font-mono font-bold text-base">
              {sim.metrics.settlingTimeS !== null ? `${sim.metrics.settlingTimeS} s` : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-border bg-background p-3">
            <div className="text-muted">Steady-state err</div>
            <div className="font-mono font-bold text-base">{sim.metrics.steadyStateError}</div>
          </div>
        </div>

        <svg viewBox={`0 0 ${svgPoints.w} ${svgPoints.h}`} className="w-full h-auto rounded-xl border border-border bg-background">
          <polyline fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="5 4" points={svgPoints.spLine} />
          <polyline fill="none" stroke="#e8b04a" strokeWidth="2.2" points={svgPoints.yLine} />
        </svg>
        <div className="flex items-center gap-4 text-[11px] text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-slate-400 inline-block" /> Setpoint</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 bg-[#e8b04a] inline-block" /> Plant response</span>
        </div>
      </div>
    </MiniToolFrame>
  );
}
