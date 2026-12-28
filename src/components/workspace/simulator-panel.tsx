"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, StepForward, RotateCcw, Cpu, Activity, CircleDot } from "lucide-react";
import { AvrSimRunner, SIM_BOARDS, type SimBoardId } from "@/lib/workspace/sim/avr-runner";
import {
  computeHcSr04EchoUs,
  computeServoAngleFromPulseUs,
  SIM_PARTS_CATALOG,
} from "@/lib/workspace/sim/parts-library";
import { simulateRcTransient } from "@/lib/workspace/sim/analog-solver";
import {
  runDesignChecks,
  type DesignCheckBomPart,
  type DesignCheckConnection,
} from "@/lib/workspace/rules";

// Minimal valid ATmega328P machine code: sets DDRB bit 5 (D13) output and toggles PORTB bit 5 in a loop
const DEMO_BLINK_HEX = [
  ":0E00000080E284B980E285B9000080E085B9FBCF5A",
  ":00000001FF",
].join("\n");

interface RecordedEvent {
  atCycle: number;
  kind: "pin" | "analog";
  target: string;
  value: number;
}

export function SimulatorPanel({
  bomParts,
  connections,
}: {
  bomParts: DesignCheckBomPart[];
  connections: DesignCheckConnection[];
}) {
  const [board, setBoard] = useState<SimBoardId>("uno");
  const [hexText, setHexText] = useState(DEMO_BLINK_HEX);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [breakpointHex, setBreakpointHex] = useState("");
  const [pins, setPins] = useState<Record<string, boolean>>({});
  const [cpuInfo, setCpuInfo] = useState({ pc: 0, cycles: 0 });
  const [serialOut, setSerialOut] = useState("");
  const [waveform, setWaveform] = useState<Record<string, boolean[]>>({
    D13: [],
    D9: [],
    D2: [],
  });

  // Virtual part inputs
  const [buttonPressed, setButtonPressed] = useState(false);
  const [potVolts, setPotVolts] = useState(2.5);
  const [servoPulseUs, setServoPulseUs] = useState(1500);
  const [hcDistanceCm, setHcDistanceCm] = useState(42);

  // Record & Replay
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState<RecordedEvent[]>([]);

  // Analog RC Probe
  const [rcR, setRcR] = useState(1000);
  const [rcCuf, setRcCuf] = useState(10);
  const [rcVs, setRcVs] = useState(5);

  const runnerRef = useRef<AvrSimRunner | null>(null);

  const designSummary = useMemo(
    () => runDesignChecks(bomParts, connections),
    [bomParts, connections]
  );

  const rcResult = useMemo(
    () =>
      simulateRcTransient({
        rOhm: Math.max(1, rcR),
        cFarad: Math.max(0.001, rcCuf) * 1e-6,
        vSource: Math.max(0.1, rcVs),
        dtSec: 0.0005,
        durationSec: 0.05,
      }),
    [rcR, rcCuf, rcVs]
  );

  const initRunner = (hex: string) => {
    const r = new AvrSimRunner(hex);
    if (breakpointHex.trim()) {
      const bp = parseInt(breakpointHex.trim(), 16);
      if (!Number.isNaN(bp)) r.breakpoints.add(bp);
    }
    runnerRef.current = r;
    setPins(r.getPinSnapshot());
    setCpuInfo({ pc: r.cpu.pc, cycles: r.cpu.cycles });
    setSerialOut("");
    setWaveform({ D13: [], D9: [], D2: [] });
  };

  useEffect(() => {
    queueMicrotask(() => initRunner(hexText));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hexText, board]);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(() => {
      const r = runnerRef.current;
      if (!r) return;
      const cyclesPerTick = Math.round(500 * speed);
      const { hitBreakpoint } = r.stepCycles(cyclesPerTick);
      const snap = r.getPinSnapshot();
      setPins(snap);
      setCpuInfo({ pc: r.cpu.pc, cycles: r.cpu.cycles });
      setSerialOut(r.getSerialOutput());
      setWaveform((prev) => ({
        D13: [...prev.D13.slice(-39), Boolean(snap.D13)],
        D9: [...prev.D9.slice(-39), Boolean(snap.D9)],
        D2: [...prev.D2.slice(-39), Boolean(snap.D2)],
      }));
      if (hitBreakpoint) setRunning(false);
    }, 50);
    return () => window.clearInterval(interval);
  }, [running, speed]);

  const handleStep = () => {
    const r = runnerRef.current;
    if (!r) return;
    r.stepCycles(1);
    const snap = r.getPinSnapshot();
    setPins(snap);
    setCpuInfo({ pc: r.cpu.pc, cycles: r.cpu.cycles });
  };

  const handleReplay = () => {
    const r = runnerRef.current;
    if (!r || recorded.length === 0) return;
    for (const ev of recorded) {
      if (ev.kind === "pin") r.setPinInput(ev.target, ev.value > 0);
      else r.setAnalogVoltage(0, ev.value);
    }
    setPins(r.getPinSnapshot());
  };

  const servoAngle = computeServoAngleFromPulseUs(servoPulseUs);
  const echoUs = computeHcSr04EchoUs(hcDistanceCm);

  return (
    <div className="space-y-4">
      {/* Top Controls */}
      <section className="ws-panel p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="ws-display font-bold text-[var(--ws-gold)] flex items-center gap-1.5">
            <Cpu className="h-4 w-4" />
            Virtual Lab Simulator
          </span>
          <select
            value={board}
            onChange={(e) => setBoard(e.target.value as SimBoardId)}
            data-testid="ws-sim-board"
            aria-label="Simulator board"
            className="ws-input text-xs w-52"
          >
            {SIM_BOARDS.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>

          <label className="ws-btn ws-btn--ghost text-[11px] cursor-pointer">
            Load .hex
            <input
              type="file"
              accept=".hex"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setHexText(await f.text());
              }}
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="ws-sim-run"
            onClick={() => setRunning((v) => !v)}
            className="ws-btn text-xs"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Pause" : "Run"}
          </button>
          <button type="button" data-testid="ws-sim-step" onClick={handleStep} className="ws-btn ws-btn--ghost text-xs">
            <StepForward className="h-3.5 w-3.5" />
            Step
          </button>
          <button
            type="button"
            data-testid="ws-sim-reset"
            onClick={() => {
              setRunning(false);
              initRunner(hexText);
            }}
            className="ws-btn ws-btn--ghost text-xs"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <select
            value={speed}
            onChange={(e) => setSpeed(Number(e.target.value))}
            aria-label="Simulation speed"
            className="ws-input text-xs w-20"
          >
            <option value={0.25}>0.25x</option>
            <option value={1}>1x</option>
            <option value={2}>2x</option>
            <option value={5}>5x</option>
          </select>
          <input
            type="text"
            placeholder="BP hex (e.g. 0004)"
            value={breakpointHex}
            onChange={(e) => setBreakpointHex(e.target.value)}
            className="ws-input text-xs w-32 py-1"
          />
        </div>
      </section>

      {designSummary.counts.fail > 0 && (
        <div className="ws-panel border-[var(--ws-danger)] p-3 text-xs text-[var(--ws-danger)]">
          Pre-simulation Design Checks flagged {designSummary.counts.fail} error(s) in your project wiring.
        </div>
      )}

      {/* Virtual Parts & Live Pins */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="lg:col-span-6 ws-panel p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h4 className="ws-display font-bold text-[var(--ws-gold)]">
              Interactive Parts ({SIM_PARTS_CATALOG.length} modules available)
            </h4>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setRecording((r) => !r)}
                className="ws-btn ws-btn--ghost text-[10px] px-2 py-1"
              >
                <CircleDot className="h-3 w-3" />
                {recording ? "Stop Rec" : "Record"}
              </button>
              <button
                type="button"
                disabled={recorded.length === 0}
                onClick={handleReplay}
                className="ws-btn ws-btn--ghost text-[10px] px-2 py-1"
              >
                Replay ({recorded.length})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {/* Virtual LED D13 */}
            <div className="border border-white/10 bg-black/25 p-3 flex items-center justify-between">
              <span>LED (D13)</span>
              <span
                data-testid="ws-sim-led-d13"
                className={`h-4 w-4 rounded-full border ${
                  pins.D13 ? "bg-[#5fd08a] shadow-[0_0_12px_#5fd08a]" : "bg-black/60 border-white/20"
                }`}
              />
            </div>

            {/* Push Button D2 */}
            <div className="border border-white/10 bg-black/25 p-3 flex items-center justify-between">
              <span>Button (D2)</span>
              <button
                type="button"
                onClick={() => {
                  const next = !buttonPressed;
                  setButtonPressed(next);
                  runnerRef.current?.setPinInput("D2", next);
                  if (recording) {
                    setRecorded((p) => [...p, { atCycle: cpuInfo.cycles, kind: "pin", target: "D2", value: next ? 1 : 0 }]);
                  }
                }}
                className="ws-btn ws-btn--ghost text-[11px] py-1 px-2"
              >
                {buttonPressed ? "Pressed" : "Released"}
              </button>
            </div>

            {/* Potentiometer A0 */}
            <label className="border border-white/10 bg-black/25 p-3 space-y-1">
              <span className="block">Potentiometer A0: {potVolts.toFixed(1)} V</span>
              <input
                type="range"
                min={0}
                max={5}
                step={0.1}
                value={potVolts}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setPotVolts(v);
                  runnerRef.current?.setAnalogVoltage(0, v);
                }}
                className="w-full"
              />
            </label>

            {/* SG90 Servo */}
            <label className="border border-white/10 bg-black/25 p-3 space-y-1">
              <span className="block">SG90 Servo: {servoAngle}° ({servoPulseUs} µs)</span>
              <input
                type="range"
                min={1000}
                max={2000}
                step={50}
                value={servoPulseUs}
                onChange={(e) => setServoPulseUs(Number(e.target.value))}
                className="w-full"
              />
            </label>

            {/* HC-SR04 Ultrasonic */}
            <label className="col-span-2 border border-white/10 bg-black/25 p-3 space-y-1">
              <span className="block">
                HC-SR04 Target Distance: {hcDistanceCm} cm (Echo pulse: {echoUs} µs)
              </span>
              <input
                type="range"
                min={2}
                max={400}
                value={hcDistanceCm}
                onChange={(e) => setHcDistanceCm(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>
        </section>

        {/* Live Pin & Register Inspector + Logic Waveform */}
        <section className="lg:col-span-6 ws-panel p-4 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h4 className="ws-display font-bold text-[var(--ws-gold)] flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" />
              Live Pins &amp; Logic Analyser
            </h4>
            <span className="ws-mono text-[11px] text-[var(--ws-muted)]">
              PC: 0x{cpuInfo.pc.toString(16)} | Cycles: {cpuInfo.cycles}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.entries(pins).map(([label, high]) => (
              <span
                key={label}
                className={`ws-mono text-[10px] px-1.5 py-0.5 border ${
                  high
                    ? "border-[var(--ws-ok)] text-[var(--ws-ok)] bg-[var(--ws-ok)]/10"
                    : "border-white/10 text-[var(--ws-muted)]"
                }`}
              >
                {label}:{high ? "1" : "0"}
              </span>
            ))}
          </div>

          {/* Logic analyser waveform */}
          <div className="border border-white/10 bg-black/40 p-2 space-y-1.5">
            {(["D13", "D9", "D2"] as const).map((ch) => {
              const samples = waveform[ch] ?? [];
              const pts = samples
                .map((v, idx) => `${idx * 8},${v ? 4 : 18}`)
                .join(" ");
              return (
                <div key={ch} className="flex items-center gap-2">
                  <span className="ws-mono text-[10px] w-8 text-[var(--ws-gold)]">{ch}</span>
                  <svg viewBox="0 0 320 22" className="h-5 flex-1">
                    {pts && (
                      <polyline
                        points={pts}
                        fill="none"
                        stroke="#e8b04a"
                        strokeWidth="1.5"
                      />
                    )}
                  </svg>
                </div>
              );
            })}
          </div>

          <pre className="ws-mono bg-black/40 border border-white/10 p-2 h-16 overflow-auto">
            {serialOut || "USART0 Serial Monitor idle."}
          </pre>
        </section>
      </div>

      {/* Analog / RC Transient Probe */}
      <section className="ws-panel p-4 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="ws-display font-bold text-[var(--ws-gold)]">
            Analog RC Circuit Probe (SPICE Transient Solver)
          </h4>
          <span className="ws-mono text-[11px] text-[var(--ws-ok)]">
            τ = {(rcResult.theoreticalTauSec * 1000).toFixed(2)} ms (measured{" "}
            {(rcResult.measuredTauSec * 1000).toFixed(2)} ms)
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label>
            <span className="text-[10px] text-[var(--ws-muted)] block">R (Ω)</span>
            <input type="number" min={1} value={rcR} onChange={(e) => setRcR(Number(e.target.value))} className="ws-input text-xs py-1" />
          </label>
          <label>
            <span className="text-[10px] text-[var(--ws-muted)] block">C (µF)</span>
            <input type="number" min={0.1} step={0.1} value={rcCuf} onChange={(e) => setRcCuf(Number(e.target.value))} className="ws-input text-xs py-1" />
          </label>
          <label>
            <span className="text-[10px] text-[var(--ws-muted)] block">Vs (V)</span>
            <input type="number" min={0.5} step={0.5} value={rcVs} onChange={(e) => setRcVs(Number(e.target.value))} className="ws-input text-xs py-1" />
          </label>
        </div>

        <svg viewBox="0 0 400 90" className="w-full h-24 border border-white/10 bg-black/40">
          <polyline
            fill="none"
            stroke="#5fd08a"
            strokeWidth="2"
            points={rcResult.samples
              .map((s, idx) => {
                const x = (idx / Math.max(1, rcResult.samples.length - 1)) * 400;
                const y = 85 - (s.vCap / Math.max(0.1, rcVs)) * 75;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
              })
              .join(" ")}
          />
        </svg>
      </section>
    </div>
  );
}
