"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";
import { solvePlanarArm, solveTwoLinkIK, type ArmLink } from "@/lib/mini/arm-lab";
import { DEFAULT_SERVO_OPTIONS } from "@/lib/mini/materials";

export function ArmLabClient() {
  const [links, setLinks] = useState<ArmLink[]>([
    { lengthMm: 100, massG: 20, angleDeg: 0, servoKey: "mg996r" },
    { lengthMm: 100, massG: 20, angleDeg: 0, servoKey: "sg90" },
  ]);
  const [payloadG, setPayloadG] = useState(100);
  const [safetyFactor, setSafetyFactor] = useState(1.5);
  const [ikX, setIkX] = useState(140);
  const [ikY, setIkY] = useState(80);
  const [ikStatus, setIkStatus] = useState<string | null>(null);

  const solved = useMemo(() => solvePlanarArm(links, payloadG), [links, payloadG]);

  const applyIK = () => {
    if (links.length < 2) return;
    const res = solveTwoLinkIK(links[0]!.lengthMm, links[1]!.lengthMm, ikX, ikY);
    if (!res.reachable) {
      setIkStatus("Unreachable target with links 1 & 2.");
      return;
    }
    setIkStatus(`Solved: J1=${res.theta1Deg}°, J2=${res.theta2Deg}°`);
    setLinks((prev) =>
      prev.map((l, idx) =>
        idx === 0 ? { ...l, angleDeg: res.theta1Deg } : idx === 1 ? { ...l, angleDeg: res.theta2Deg } : l
      )
    );
  };

  const scale = 1.0;
  const ox = 220;
  const oy = 250;

  const rightPanel = (
    <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
      <div className="font-semibold">Joint Controls &amp; Load</div>
      <label className="block space-y-1">
        <span className="text-muted">Payload mass (g)</span>
        <input type="number" value={payloadG} onChange={(e) => setPayloadG(Number(e.target.value))} className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono" />
      </label>
      <label className="block space-y-1">
        <span className="text-muted">Safety factor (×)</span>
        <input type="number" step={0.1} value={safetyFactor} onChange={(e) => setSafetyFactor(Number(e.target.value))} className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono" />
      </label>

      <div className="space-y-2 border-t border-border pt-2">
        {links.map((link, idx) => (
          <div key={idx} className="rounded-xl border border-border bg-background p-2.5 space-y-1.5">
            <div className="flex items-center justify-between font-semibold">
              <span>Link {idx + 1}</span>
              {links.length > 2 && (
                <button type="button" onClick={() => setLinks(links.filter((_, i) => i !== idx))} className="text-muted hover:text-red-400">
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
            <label className="block">
              <div className="flex justify-between font-mono text-[11px]"><span>Angle</span><span>{link.angleDeg}°</span></div>
              <input type="range" min={-180} max={180} value={link.angleDeg} onChange={(e) => setLinks(links.map((l, i) => i === idx ? { ...l, angleDeg: Number(e.target.value) } : l))} className="w-full" />
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input type="number" title="Length mm" value={link.lengthMm} onChange={(e) => setLinks(links.map((l, i) => i === idx ? { ...l, lengthMm: Number(e.target.value) } : l))} className="rounded border border-border bg-surface px-2 py-1 font-mono text-[11px]" />
              <select value={link.servoKey} onChange={(e) => setLinks(links.map((l, i) => i === idx ? { ...l, servoKey: e.target.value } : l))} className="rounded border border-border bg-surface px-1 py-1 text-[10px]">
                {DEFAULT_SERVO_OPTIONS.map((s) => (
                  <option key={s.key} value={s.key}>{s.name} ({s.stallTorqueKgCm} kg·cm*)</option>
                ))}
              </select>
            </div>
          </div>
        ))}
        {links.length < 6 && (
          <button type="button" data-testid="mini-arm-add-link" onClick={() => setLinks([...links, { lengthMm: 70, massG: 15, angleDeg: 0, servoKey: "sg90" }])} className="w-full inline-flex items-center justify-center gap-1 rounded-full border border-border py-1.5 hover:bg-muted/10">
            <Plus className="h-3 w-3" /> Add link (up to 6)
          </button>
        )}
      </div>

      <div className="border-t border-border pt-2 space-y-1.5">
        <div className="font-semibold">2-Link IK Target (mm)</div>
        <div className="grid grid-cols-2 gap-1.5">
          <input type="number" value={ikX} onChange={(e) => setIkX(Number(e.target.value))} className="rounded border border-border bg-background px-2 py-1 font-mono" />
          <input type="number" value={ikY} onChange={(e) => setIkY(Number(e.target.value))} className="rounded border border-border bg-background px-2 py-1 font-mono" />
        </div>
        <button type="button" data-testid="mini-arm-solve-ik" onClick={applyIK} className="w-full rounded-full bg-primary py-1.5 font-medium text-primary-fg">
          Solve IK
        </button>
        {ikStatus && <p className="text-[11px] text-muted">{ikStatus}</p>}
      </div>
    </div>
  );

  return (
    <MiniToolFrame
      toolKey="arm-lab"
      title="Arm Lab"
      honestNote="Ideal rigid links, no flex or backlash. *Servo torques are typical values, check datasheet."
      mobileSupport="Best on a laptop"
      rightPanel={rightPanel}
      howItWorks={[
        "Computes planar forward kinematics, static gravity holding torque per joint, and analytic 2-link inverse kinematics.",
        "Checks required torque × safety factor against typical servo stall torque ratings.",
      ]}
      whatItCantDo={[
        "Ignores dynamic acceleration torque, link bending, and gear backlash.",
        "Never drive a hobby servo continuously at its stall torque rating.",
      ]}
    >
      <div className="space-y-4 rounded-2xl border border-border bg-surface p-4">
        <svg viewBox="0 0 520 320" className="w-full h-auto rounded-xl border border-border bg-background">
          {/* Reach envelope */}
          <circle cx={ox} cy={oy} r={solved.totalReachMm * scale} fill="none" stroke="rgba(148,163,184,0.2)" strokeDasharray="5 5" />
          <line x1={20} y1={oy} x2={500} y2={oy} stroke="rgba(148,163,184,0.3)" />
          {solved.joints.map((j, idx) => {
            const nx = idx < solved.joints.length - 1 ? solved.joints[idx + 1]!.xMm : solved.endEffector.xMm;
            const ny = idx < solved.joints.length - 1 ? solved.joints[idx + 1]!.yMm : solved.endEffector.yMm;
            return (
              <g key={idx}>
                <line x1={ox + j.xMm * scale} y1={oy - j.yMm * scale} x2={ox + nx * scale} y2={oy - ny * scale} stroke="#e8b04a" strokeWidth={6} strokeLinecap="round" />
                <circle cx={ox + j.xMm * scale} cy={oy - j.yMm * scale} r={7} fill="#0f172a" stroke="#f8fafc" strokeWidth={2} />
              </g>
            );
          })}
          <circle cx={ox + solved.endEffector.xMm * scale} cy={oy - solved.endEffector.yMm * scale} r={6} fill="#3b82f6" />
        </svg>

        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-xs" data-testid="mini-arm-torque-table">
          {solved.joints.map((j, idx) => {
            const servo = DEFAULT_SERVO_OPTIONS.find((s) => s.key === links[idx]?.servoKey) ?? DEFAULT_SERVO_OPTIONS[0]!;
            const reqWithSf = j.torqueKgCm * safetyFactor;
            const status = reqWithSf <= servo.stallTorqueKgCm * 0.7 ? "PASS" : reqWithSf <= servo.stallTorqueKgCm ? "WARN" : "FAIL";
            return (
              <div key={idx} className="rounded-xl border border-border bg-background p-3 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">Joint {idx + 1}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    status === "PASS" ? "bg-green-500/15 text-green-400" : status === "WARN" ? "bg-amber-500/15 text-amber-300" : "bg-red-500/15 text-red-400"
                  }`}>{status}</span>
                </div>
                <div className="font-mono text-sm font-bold">{j.torqueKgCm.toFixed(2)} kg·cm</div>
                <div className="text-[11px] text-muted">{j.torqueNm.toFixed(4)} N·m · w/ SF: {reqWithSf.toFixed(2)} kg·cm</div>
              </div>
            );
          })}
        </div>
      </div>
    </MiniToolFrame>
  );
}
