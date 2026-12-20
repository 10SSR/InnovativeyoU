"use client";

import { useEffect, useState } from "react";

export function LedResistorCalcWidget() {
  const [vs, setVs] = useState("5");
  const [vf, setVf] = useState("2.0");
  const [ifMa, setIfMa] = useState("20");

  const vSupply = Number(vs) || 0;
  const vForward = Number(vf) || 0;
  const iAmps = (Number(ifMa) || 0) / 1000;
  const rOhm = iAmps > 0 && vSupply > vForward ? (vSupply - vForward) / iAmps : 0;
  const pMw = rOhm > 0 ? iAmps * iAmps * rOhm * 1000 : 0;

  return (
    <div className="space-y-2 text-xs">
      <div className="grid grid-cols-3 gap-1.5">
        <label>
          <span className="text-[10px] opacity-75 block">Vs (V)</span>
          <input type="number" step="0.1" value={vs} onChange={(e) => setVs(e.target.value)} className="ws-input text-xs py-1" />
        </label>
        <label>
          <span className="text-[10px] opacity-75 block">Vf (V)</span>
          <input type="number" step="0.1" value={vf} onChange={(e) => setVf(e.target.value)} className="ws-input text-xs py-1" />
        </label>
        <label>
          <span className="text-[10px] opacity-75 block">If (mA)</span>
          <input type="number" value={ifMa} onChange={(e) => setIfMa(e.target.value)} className="ws-input text-xs py-1" />
        </label>
      </div>
      <div className="ws-mono border border-white/10 bg-black/25 p-2">
        <p>R = {rOhm > 0 ? `${rOhm.toFixed(1)} Ω` : "—"}</p>
        <p>Power = {pMw > 0 ? `${pMw.toFixed(1)} mW` : "—"}</p>
      </div>
    </div>
  );
}

export function OhmsLawCalcWidget() {
  const [v, setV] = useState("5");
  const [r, setR] = useState("1000");

  const volts = Number(v) || 0;
  const ohms = Number(r) || 0;
  const amps = ohms > 0 ? volts / ohms : 0;
  const watts = volts * amps;

  return (
    <div className="space-y-2 text-xs">
      <div className="grid grid-cols-2 gap-1.5">
        <label>
          <span className="text-[10px] opacity-75 block">Voltage (V)</span>
          <input type="number" step="0.1" value={v} onChange={(e) => setV(e.target.value)} className="ws-input text-xs py-1" />
        </label>
        <label>
          <span className="text-[10px] opacity-75 block">Resistance (Ω)</span>
          <input type="number" value={r} onChange={(e) => setR(e.target.value)} className="ws-input text-xs py-1" />
        </label>
      </div>
      <div className="ws-mono border border-white/10 bg-black/25 p-2">
        <p>I = {(amps * 1000).toFixed(2)} mA</p>
        <p>P = {(watts * 1000).toFixed(2)} mW</p>
      </div>
    </div>
  );
}

export function VoltageDividerCalcWidget() {
  const [vin, setVin] = useState("5");
  const [r1, setR1] = useState("1000");
  const [r2, setR2] = useState("2000");

  const vIn = Number(vin) || 0;
  const a = Number(r1) || 0;
  const b = Number(r2) || 0;
  const vOut = a + b > 0 ? vIn * (b / (a + b)) : 0;

  return (
    <div className="space-y-2 text-xs">
      <div className="grid grid-cols-3 gap-1.5">
        <label>
          <span className="text-[10px] opacity-75 block">Vin (V)</span>
          <input type="number" step="0.1" value={vin} onChange={(e) => setVin(e.target.value)} className="ws-input text-xs py-1" />
        </label>
        <label>
          <span className="text-[10px] opacity-75 block">R1 (Ω)</span>
          <input type="number" value={r1} onChange={(e) => setR1(e.target.value)} className="ws-input text-xs py-1" />
        </label>
        <label>
          <span className="text-[10px] opacity-75 block">R2 (Ω)</span>
          <input type="number" value={r2} onChange={(e) => setR2(e.target.value)} className="ws-input text-xs py-1" />
        </label>
      </div>
      <div className="ws-mono border border-white/10 bg-black/25 p-2">
        <p>Vout = {vOut.toFixed(2)} V</p>
      </div>
    </div>
  );
}

export function BatteryRuntimeCalcWidget() {
  const [mah, setMah] = useState("2000");
  const [drawMa, setDrawMa] = useState("120");
  const cap = Number(mah) || 0;
  const draw = Number(drawMa) || 0;
  const hrs = draw > 0 ? (cap * 0.8) / draw : 0;

  return (
    <div className="space-y-2 text-xs">
      <div className="grid grid-cols-2 gap-1.5">
        <label>
          <span className="text-[10px] opacity-75 block">Capacity (mAh)</span>
          <input type="number" value={mah} onChange={(e) => setMah(e.target.value)} className="ws-input text-xs py-1" />
        </label>
        <label>
          <span className="text-[10px] opacity-75 block">Avg Draw (mA)</span>
          <input type="number" value={drawMa} onChange={(e) => setDrawMa(e.target.value)} className="ws-input text-xs py-1" />
        </label>
      </div>
      <div className="ws-mono border border-white/10 bg-black/25 p-2">
        <p>Est. Runtime ≈ {hrs.toFixed(2)} h (80% usable)</p>
      </div>
    </div>
  );
}

export function BenchTimerWidget() {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [running]);

  const mins = String(Math.floor(seconds / 60)).padStart(2, "0");
  const secs = String(seconds % 60).padStart(2, "0");

  return (
    <div className="space-y-3 text-center">
      <p className="ws-mono text-2xl font-bold">{mins}:{secs}</p>
      <div className="flex justify-center gap-2">
        <button type="button" onClick={() => setRunning((r) => !r)} className="ws-btn text-xs">
          {running ? "Pause" : "Start"}
        </button>
        <button type="button" onClick={() => { setRunning(false); setSeconds(0); }} className="ws-btn ws-btn--ghost text-xs">
          Reset
        </button>
      </div>
    </div>
  );
}

export function ScratchChecklistWidget() {
  const [items, setItems] = useState<{ id: string; text: string; done: boolean }[]>([]);
  const [draft, setDraft] = useState("");
  return (
    <div className="space-y-2 text-xs">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
          setItems((p) => [...p, { id: String(Date.now()), text: draft.trim(), done: false }]);
          setDraft("");
        }}
        className="flex gap-1.5"
      >
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Add item..." className="ws-input text-xs py-1 flex-1" />
        <button type="submit" className="ws-btn text-xs px-2.5">+</button>
      </form>
      <ul className="space-y-1">
        {items.map((it) => (
          <li key={it.id} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={it.done}
              onChange={() => setItems((p) => p.map((x) => (x.id === it.id ? { ...x, done: !x.done } : x)))}
            />
            <span className={it.done ? "line-through opacity-60" : ""}>{it.text}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function ScratchNotesWidget() {
  const [text, setText] = useState("");
  return (
    <textarea
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="Quick bench notes..."
      className="ws-input h-full min-h-[110px] text-xs resize-none"
    />
  );
}

export function ImageBoardWidget({
  imageUrl,
  onUpload,
  onClear,
}: {
  imageUrl: string | null;
  onUpload: (file: File) => void;
  onClear: () => void;
}) {
  return (
    <div className="space-y-2 text-xs">
      {imageUrl ? (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageUrl} alt="Image board reference" className="w-full max-h-40 object-contain border border-white/10" />
          <button type="button" onClick={onClear} className="ws-btn ws-btn--ghost text-[11px]">
            Remove image
          </button>
        </div>
      ) : (
        <label className="block border border-dashed border-[var(--ws-line)] p-4 text-center cursor-pointer">
          <span>Click to pin JPG / PNG / WebP</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onUpload(f);
            }}
          />
        </label>
      )}
    </div>
  );
}
