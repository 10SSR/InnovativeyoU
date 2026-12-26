"use client";

import { useMemo, useState } from "react";
import { Copy, RotateCcw } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";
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
  type CalcCategory,
  type CalcResult,
} from "@/lib/mini/calculators";
import { toast } from "@/components/ui/toast";

interface CalcDef {
  id: string;
  category: CalcCategory;
  name: string;
  defaults: Record<string, number>;
  fields: Array<{ key: string; label: string; unit: string; step?: number }>;
  run: (v: Record<string, number>) => CalcResult;
}

const CALCS: CalcDef[] = [
  {
    id: "drive-torque",
    category: "Motors and Drive",
    name: "Robot drive torque",
    defaults: { massKg: 2, wheelRadiusMm: 32, slopeDeg: 10, rollingCoeff: 0.04, safetyFactor: 1.5, motorCount: 2 },
    fields: [
      { key: "massKg", label: "Robot mass", unit: "kg", step: 0.1 },
      { key: "wheelRadiusMm", label: "Wheel radius", unit: "mm", step: 1 },
      { key: "slopeDeg", label: "Max slope", unit: "deg", step: 1 },
      { key: "rollingCoeff", label: "Rolling coeff (μ)", unit: "", step: 0.01 },
      { key: "safetyFactor", label: "Safety factor", unit: "×", step: 0.1 },
      { key: "motorCount", label: "Drive motors", unit: "qty", step: 1 },
    ],
    run: (v) => calcDriveTorque(v as never),
  },
  {
    id: "wheel-speed",
    category: "Motors and Drive",
    name: "Wheel speed & gearing",
    defaults: { rpm: 300, wheelDiameterMm: 65, gearRatio: 1 },
    fields: [
      { key: "rpm", label: "Motor RPM", unit: "rpm", step: 10 },
      { key: "wheelDiameterMm", label: "Wheel diameter", unit: "mm", step: 1 },
      { key: "gearRatio", label: "Gear ratio", unit: ":1", step: 0.5 },
    ],
    run: (v) => calcWheelSpeed(v as never),
  },
  {
    id: "battery-runtime",
    category: "Power and Battery",
    name: "Battery runtime",
    defaults: { capacityMah: 2200, avgCurrentMa: 600, usablePct: 80 },
    fields: [
      { key: "capacityMah", label: "Pack capacity", unit: "mAh", step: 100 },
      { key: "avgCurrentMa", label: "Average current", unit: "mA", step: 50 },
      { key: "usablePct", label: "Usable capacity", unit: "%", step: 5 },
    ],
    run: (v) => calcBatteryRuntime(v as never),
  },
  {
    id: "reg-heat",
    category: "Power and Battery",
    name: "Regulator heat",
    defaults: { vIn: 9, vOut: 5, currentMa: 300 },
    fields: [
      { key: "vIn", label: "Input voltage", unit: "V", step: 0.1 },
      { key: "vOut", label: "Output voltage", unit: "V", step: 0.1 },
      { key: "currentMa", label: "Load current", unit: "mA", step: 50 },
    ],
    run: (v) => calcRegulatorHeat(v as never),
  },
  {
    id: "wire-drop",
    category: "Wiring and Protection",
    name: "Wire gauge & voltage drop",
    defaults: { currentA: 2, oneWayLengthM: 1, areaMm2: 0.5 },
    fields: [
      { key: "currentA", label: "Current", unit: "A", step: 0.5 },
      { key: "oneWayLengthM", label: "One-way length", unit: "m", step: 0.1 },
      { key: "areaMm2", label: "Wire area", unit: "mm²", step: 0.1 },
    ],
    run: (v) => calcWireVoltageDrop(v as never),
  },
  {
    id: "drone-twr",
    category: "Drone",
    name: "Thrust-to-weight & hover",
    defaults: { auwGrams: 1200, motorCount: 4, maxThrustPerMotorG: 700, batteryMah: 2200, hoverCurrentA: 12 },
    fields: [
      { key: "auwGrams", label: "All-up weight", unit: "g", step: 50 },
      { key: "motorCount", label: "Motors", unit: "qty", step: 1 },
      { key: "maxThrustPerMotorG", label: "Max thrust/motor", unit: "g", step: 50 },
      { key: "batteryMah", label: "Battery", unit: "mAh", step: 100 },
      { key: "hoverCurrentA", label: "Hover current", unit: "A", step: 1 },
    ],
    run: (v) => calcDroneThrustToWeight(v as never),
  },
  {
    id: "arm-torque",
    category: "Mechanical",
    name: "2-link arm shoulder torque",
    defaults: { link1Mm: 100, link2Mm: 100, mass1G: 20, mass2G: 20, payloadG: 100 },
    fields: [
      { key: "link1Mm", label: "Link 1 length", unit: "mm", step: 5 },
      { key: "link2Mm", label: "Link 2 length", unit: "mm", step: 5 },
      { key: "mass1G", label: "Link 1 mass", unit: "g", step: 5 },
      { key: "mass2G", label: "Link 2 mass", unit: "g", step: 5 },
      { key: "payloadG", label: "Payload mass", unit: "g", step: 10 },
    ],
    run: (v) => calcTwoLinkArmTorque(v as never),
  },
  {
    id: "led-resistor",
    category: "Electronics",
    name: "LED series resistor",
    defaults: { vSupply: 5, vForward: 2.0, currentMa: 15 },
    fields: [
      { key: "vSupply", label: "Supply voltage", unit: "V", step: 0.1 },
      { key: "vForward", label: "LED forward V", unit: "V", step: 0.1 },
      { key: "currentMa", label: "Target current", unit: "mA", step: 1 },
    ],
    run: (v) => calcLedResistor(v as never),
  },
  {
    id: "voltage-divider",
    category: "Electronics",
    name: "Voltage divider",
    defaults: { vIn: 5, r1Ohm: 1000, r2Ohm: 2000 },
    fields: [
      { key: "vIn", label: "Input voltage", unit: "V", step: 0.1 },
      { key: "r1Ohm", label: "Top resistor R1", unit: "Ω", step: 100 },
      { key: "r2Ohm", label: "Bottom resistor R2", unit: "Ω", step: 100 },
    ],
    run: (v) => calcVoltageDivider(v as never),
  },
  {
    id: "rc-time",
    category: "Electronics",
    name: "RC time constant",
    defaults: { rOhm: 1000, cUf: 100 },
    fields: [
      { key: "rOhm", label: "Resistance R", unit: "Ω", step: 100 },
      { key: "cUf", label: "Capacitance C", unit: "µF", step: 10 },
    ],
    run: (v) => calcRcTimeConstant(v as never),
  },
  {
    id: "adc-volts",
    category: "Electronics",
    name: "ADC counts to volts",
    defaults: { counts: 512, bits: 10, vRef: 5 },
    fields: [
      { key: "counts", label: "ADC reading", unit: "cnt", step: 1 },
      { key: "bits", label: "Resolution", unit: "bits", step: 1 },
      { key: "vRef", label: "Reference V", unit: "V", step: 0.1 },
    ],
    run: (v) => calcAdcToVolts(v as never),
  },
  {
    id: "pwm-avg",
    category: "Electronics",
    name: "PWM duty to avg volts",
    defaults: { vHigh: 5, dutyPct: 50 },
    fields: [
      { key: "vHigh", label: "Logic high V", unit: "V", step: 0.1 },
      { key: "dutyPct", label: "Duty cycle", unit: "%", step: 1 },
    ],
    run: (v) => calcPwmAverage(v as never),
  },
];

const CATEGORIES: CalcCategory[] = [
  "Motors and Drive",
  "Power and Battery",
  "Wiring and Protection",
  "Drone",
  "Mechanical",
  "Electronics",
];

export function CalculatorsClient() {
  const [activeId, setActiveId] = useState(CALCS[0]!.id);
  const active = CALCS.find((c) => c.id === activeId) ?? CALCS[0]!;
  const [valuesByCalc, setValuesByCalc] = useState<Record<string, Record<string, number>>>({});

  const values = useMemo(
    () => ({ ...active.defaults, ...(valuesByCalc[active.id] ?? {}) }),
    [active, valuesByCalc]
  );
  const result = useMemo(() => active.run(values), [active, values]);

  const setField = (key: string, num: number) => {
    setValuesByCalc((prev) => ({
      ...prev,
      [active.id]: { ...values, [key]: Number.isFinite(num) ? num : 0 },
    }));
  };

  const resetActive = () => {
    setValuesByCalc((prev) => ({ ...prev, [active.id]: { ...active.defaults } }));
  };

  const copyResult = async () => {
    try {
      await navigator.clipboard.writeText(
        `${active.name} (Estimate): ${result.primaryValue}\nFormula: ${result.formula}`
      );
      toast("Result copied", { type: "success" });
    } catch {
      toast("Could not copy result", { type: "error" });
    }
  };

  const leftPanel = (
    <div className="rounded-2xl border border-border bg-surface p-3 space-y-3 text-xs">
      {CATEGORIES.map((cat) => (
        <div key={cat}>
          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
            {cat}
          </div>
          <div className="space-y-0.5">
            {CALCS.filter((c) => c.category === cat).map((c) => (
              <button
                key={c.id}
                type="button"
                data-testid={`mini-calc-select-${c.id}`}
                onClick={() => setActiveId(c.id)}
                className={`w-full rounded-xl px-2.5 py-1.5 text-left transition-colors ${
                  c.id === active.id
                    ? "bg-primary/15 font-semibold text-foreground"
                    : "text-muted hover:bg-muted/10 hover:text-foreground"
                }`}
              >
                {c.name}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <MiniToolFrame
      toolKey="calculators"
      title="Engineering Calculators"
      honestNote="All results are estimates using typical values. Check your datasheet."
      mobileSupport="Works on phone"
      leftPanel={leftPanel}
      howItWorks={[
        "Every calculator runs pure deterministic formulas directly in your browser.",
        "Adjust any input to recalculate instantly with units, formula, and assumptions shown.",
      ]}
      whatItCantDo={[
        "Does not account for temperature derating, aging, friction spikes, or real motor curves.",
        "Does not replace checking component datasheets or bench testing.",
      ]}
    >
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] text-muted">{active.category}</div>
            <h2 className="text-xl font-bold">{active.name}</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="mini-calc-reset"
              onClick={resetActive}
              className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted/10"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
            <button
              type="button"
              data-testid="mini-calc-copy"
              onClick={copyResult}
              className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted/10"
            >
              <Copy className="h-3.5 w-3.5" /> Copy
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {active.fields.map((f) => (
            <label key={f.key} className="space-y-1 text-xs">
              <span className="text-muted">
                {f.label} {f.unit ? `(${f.unit})` : ""}
              </span>
              <input
                type="number"
                step={f.step ?? 1}
                data-testid={`mini-calc-input-${f.key}`}
                value={values[f.key] ?? 0}
                onChange={(e) => setField(f.key, Number(e.target.value))}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-sm outline-none focus:border-primary"
              />
            </label>
          ))}
        </div>

        {/* Result card */}
        <div
          className="rounded-2xl border border-border bg-background p-4 space-y-3"
          data-testid="mini-calc-result"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs text-muted">{result.primaryLabel}</span>
            <span className="rounded-full border border-border px-2 py-0.5 text-[10px] uppercase text-muted">
              Estimate
            </span>
          </div>
          <div className="font-mono text-2xl font-bold">{result.primaryValue}</div>
          {result.secondary && (
            <div className="flex flex-wrap gap-4 border-t border-border pt-2.5 text-xs">
              {result.secondary.map((s) => (
                <div key={s.label}>
                  <span className="text-muted">{s.label}: </span>
                  <span className="font-mono font-semibold">{s.value}</span>
                </div>
              ))}
            </div>
          )}
          {result.warning && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-300">
              {result.warning}
            </div>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 text-xs">
          <div className="rounded-xl border border-border p-3">
            <div className="font-semibold mb-1">Formula</div>
            <code className="font-mono text-muted">{result.formula}</code>
          </div>
          <div className="rounded-xl border border-border p-3">
            <div className="font-semibold mb-1">What this means</div>
            <p className="text-muted">{result.meaning}</p>
          </div>
        </div>

        <div className="rounded-xl border border-border p-3 text-xs">
          <div className="font-semibold mb-1">Assumptions</div>
          <ul className="list-disc pl-4 space-y-0.5 text-muted">
            {result.assumptions.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </div>
      </div>
    </MiniToolFrame>
  );
}
