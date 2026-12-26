"use client";

import { useMemo, useState } from "react";
import { MiniToolFrame } from "./tool-frame";
import { DEFAULT_MATERIALS } from "@/lib/mini/materials";
import { computeStrengthCheck, type StrengthShape } from "@/lib/mini/strength";

export function StrengthCheckClient() {
  const [shape, setShape] = useState<StrengthShape>("cantilever");
  const [matKey, setMatKey] = useState("pla");
  const mat = DEFAULT_MATERIALS.find((m) => m.key === matKey) ?? DEFAULT_MATERIALS[0]!;
  const [loadN, setLoadN] = useState(20);
  const [lengthMm, setLengthMm] = useState(100);
  const [widthMm, setWidthMm] = useState(15);
  const [heightMm, setHeightMm] = useState(6);
  const [torqueNm, setTorqueNm] = useState(2);
  const [knockdown, setKnockdown] = useState(mat.defaultLayerKnockdown);

  const result = useMemo(
    () =>
      computeStrengthCheck({
        shape,
        loadN,
        lengthMm,
        widthMm,
        heightMm,
        torqueNm,
        yieldMpa: mat.yieldStrengthMpa,
        modulusGpa: mat.youngsModulusGpa,
        shearMpa: mat.shearStrengthMpa,
        layerKnockdown: knockdown,
      }),
    [shape, loadN, lengthMm, widthMm, heightMm, torqueNm, mat, knockdown]
  );

  return (
    <MiniToolFrame
      toolKey="strength-check"
      title="Strength Check"
      honestNote="Rough check using standard formulas for simple shapes. It is not a full stress analysis."
      mobileSupport="Best on a laptop"
      howItWorks={[
        "Uses closed-form Euler-Bernoulli beam bending, torsion, and single-shear bolt equations.",
        "Applies an editable Z-layer knockdown factor for 3D-printed parts.",
      ]}
      whatItCantDo={[
        "Does not model stress concentrations (holes, fillets), buckling, fatigue, or creep.",
        "Material properties are typical unverified values — check your supplier datasheet.",
      ]}
    >
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-5 text-xs">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="space-y-1">
            <span className="text-muted">Shape</span>
            <select value={shape} onChange={(e) => setShape(e.target.value as StrengthShape)} className="w-full rounded-xl border border-border bg-background px-3 py-2">
              <option value="cantilever">Cantilever beam</option>
              <option value="simply_supported">Simply supported beam</option>
              <option value="rod_torsion">Round rod in torsion</option>
              <option value="bolt_shear">Bolt in single shear</option>
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-muted">Material (typical, unverified)</span>
            <select
              value={matKey}
              onChange={(e) => {
                const next = DEFAULT_MATERIALS.find((m) => m.key === e.target.value) ?? DEFAULT_MATERIALS[0]!;
                setMatKey(next.key);
                setKnockdown(next.defaultLayerKnockdown);
              }}
              className="w-full rounded-xl border border-border bg-background px-3 py-2"
            >
              {DEFAULT_MATERIALS.map((m) => (
                <option key={m.key} value={m.key}>{m.name}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-muted">Layer knockdown factor (0.1–1.0)</span>
            <input type="number" step={0.05} min={0.1} max={1} value={knockdown} onChange={(e) => setKnockdown(Number(e.target.value))} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
          </label>
          {shape !== "rod_torsion" ? (
            <label className="space-y-1">
              <span className="text-muted">Load (N)</span>
              <input type="number" value={loadN} onChange={(e) => setLoadN(Number(e.target.value))} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
            </label>
          ) : (
            <label className="space-y-1">
              <span className="text-muted">Torque (N·m)</span>
              <input type="number" value={torqueNm} onChange={(e) => setTorqueNm(Number(e.target.value))} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
            </label>
          )}
          <label className="space-y-1">
            <span className="text-muted">Length (mm)</span>
            <input type="number" value={lengthMm} onChange={(e) => setLengthMm(Number(e.target.value))} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
          </label>
          <label className="space-y-1">
            <span className="text-muted">{shape === "rod_torsion" || shape === "bolt_shear" ? "Diameter (mm)" : "Width b (mm)"}</span>
            <input type="number" value={widthMm} onChange={(e) => setWidthMm(Number(e.target.value))} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
          </label>
          {(shape === "cantilever" || shape === "simply_supported") && (
            <label className="space-y-1">
              <span className="text-muted">Thickness h (mm)</span>
              <input type="number" value={heightMm} onChange={(e) => setHeightMm(Number(e.target.value))} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono" />
            </label>
          )}
        </div>

        <div className="rounded-2xl border border-border bg-background p-4 grid gap-3 sm:grid-cols-4" data-testid="mini-strength-result">
          <div>
            <div className="text-muted">Status</div>
            <div className={`mt-1 inline-block rounded-full px-3 py-0.5 text-xs font-bold ${
              result.status === "PASS" ? "bg-green-500/15 text-green-400" : result.status === "WARN" ? "bg-amber-500/15 text-amber-300" : "bg-red-500/15 text-red-400"
            }`}>{result.status}</div>
          </div>
          <div>
            <div className="text-muted">Max Stress</div>
            <div className="font-mono text-lg font-bold">{result.maxStressMpa} MPa</div>
          </div>
          <div>
            <div className="text-muted">Safety Factor</div>
            <div className="font-mono text-lg font-bold">{result.safetyFactor}×</div>
          </div>
          <div>
            <div className="text-muted">Deflection</div>
            <div className="font-mono text-lg font-bold">{result.deflectionMm !== null ? `${result.deflectionMm} mm` : "—"}</div>
          </div>
        </div>

        <div className="rounded-xl border border-border p-3 space-y-1">
          <div className="font-semibold">Formula &amp; Source</div>
          <div className="font-mono text-muted">{result.formula}</div>
          <div className="text-[11px] text-muted">{mat.source} (verified: false)</div>
        </div>
      </div>
    </MiniToolFrame>
  );
}
