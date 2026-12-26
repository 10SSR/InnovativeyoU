"use client";

import { useState } from "react";
import { MiniToolFrame } from "./tool-frame";

const INITIAL_CHECKS = [
  { id: "size", label: "Board dimensions match my enclosure", done: false },
  { id: "holes", label: "Mounting hole positions & diameter verified", done: false },
  { id: "trace", label: "Min trace/space checked against my fab's limits", done: false },
  { id: "drill", label: "Drill sizes verified in Excellon file", done: false },
  { id: "silk", label: "Silkscreen labels & polarity marks are readable", done: false },
];

export function PcbViewerClient() {
  const [checks, setChecks] = useState(INITIAL_CHECKS);
  const [boardW, setBoardW] = useState(70);
  const [boardH, setBoardH] = useState(50);
  const [layers, setLayers] = useState({
    topCopper: true,
    bottomCopper: true,
    silkscreen: true,
    outline: true,
    drill: true,
  });

  const toggleLayer = (k: keyof typeof layers) =>
    setLayers((prev) => ({ ...prev, [k]: !prev[k] }));

  return (
    <MiniToolFrame
      toolKey="pcb-viewer"
      title="PCB Viewer"
      honestNote="View only. This is not a PCB design tool."
      mobileSupport="Best on a laptop"
      leftPanel={
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
          <div className="font-semibold">Layers</div>
          {(Object.keys(layers) as Array<keyof typeof layers>).map((k) => (
            <label key={k} className="flex items-center gap-2 capitalize">
              <input type="checkbox" checked={layers[k]} onChange={() => toggleLayer(k)} />
              <span>{k.replace(/([A-Z])/g, " $1")}</span>
            </label>
          ))}
          <div className="border-t border-border pt-2 space-y-1.5">
            <div className="font-semibold">Board Size (mm)</div>
            <div className="grid grid-cols-2 gap-1.5">
              <input type="number" value={boardW} onChange={(e) => setBoardW(Number(e.target.value))} className="rounded border border-border bg-background px-2 py-1 font-mono" />
              <input type="number" value={boardH} onChange={(e) => setBoardH(Number(e.target.value))} className="rounded border border-border bg-background px-2 py-1 font-mono" />
            </div>
          </div>
        </div>
      }
      rightPanel={
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-2 text-xs">
          <div className="font-semibold">Pre-order Checklist</div>
          {checks.map((c) => (
            <label key={c.id} className="flex items-start gap-2">
              <input
                type="checkbox"
                checked={c.done}
                onChange={() =>
                  setChecks((prev) => prev.map((x) => (x.id === c.id ? { ...x, done: !x.done } : x)))
                }
              />
              <span className={c.done ? "line-through text-muted" : ""}>{c.label}</span>
            </label>
          ))}
        </div>
      }
      howItWorks={[
        "Displays a conceptual layer preview and interactive pre-order fab checklist.",
        "Toggle individual layers (top/bottom copper, silkscreen, outline, drill).",
      ]}
      whatItCantDo={[
        "Full binary Gerber RS-274X zip rendering is not bundled yet.",
        "Does not verify fab DRC rules unless you check them manually against your fab's limits.",
      ]}
    >
      <div className="rounded-2xl border border-border bg-surface p-5 flex items-center justify-center">
        <svg viewBox="0 0 360 260" className="w-full max-w-[540px] h-auto rounded-xl border border-border bg-[#0b0e14]">
          {layers.outline && (
            <rect x="40" y="30" width="280" height="200" rx="12" fill="rgba(16,185,129,0.16)" stroke="#10b981" strokeWidth="2.5" />
          )}
          {layers.bottomCopper && (
            <path d="M 70 180 L 160 180 L 200 140 L 280 140" fill="none" stroke="rgba(59,130,246,0.65)" strokeWidth="4" />
          )}
          {layers.topCopper && (
            <path d="M 70 80 L 180 80 L 220 120 L 280 120" fill="none" stroke="rgba(239,68,68,0.8)" strokeWidth="4" />
          )}
          {layers.drill &&
            [[58, 48], [302, 48], [58, 212], [302, 212]].map(([cx, cy], i) => (
              <circle key={i} cx={cx} cy={cy} r="7" fill="#0b0e14" stroke="#cbd5e1" strokeWidth="1.5" />
            ))}
          {layers.silkscreen && (
            <text x="180" y="218" fill="#f8fafc" fontSize="11" fontFamily="ui-monospace, monospace" textAnchor="middle">
              SAMPLE PREVIEW · {boardW}×{boardH} mm
            </text>
          )}
        </svg>
      </div>
    </MiniToolFrame>
  );
}
