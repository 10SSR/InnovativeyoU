"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import JSZip from "jszip";
import {
  AlertTriangle,
  Eye,
  EyeOff,
  FileArchive,
  FlipHorizontal2,
  Maximize2,
  Ruler,
  Upload,
} from "lucide-react";
import {
  GERBER_ROLE_LABELS,
  type GerberLayerRole,
  parseManufacturingFile,
  type ParsedGerberLayer,
} from "@/lib/pcb/gerber-parser";
import { bboxEmpty, bboxUnion, dist, type Vec2 } from "@/lib/pcb/geometry";
import {
  fitViewportToBBox,
  screenToWorld,
  type Viewport,
  zoomAtScreenPoint,
} from "@/lib/pcb/renderer";
import { MASK_COLORS, type MaskColorId, type PreOrderCheckItem } from "@/lib/pcb/types";
import { formatCoord, type UnitMode } from "@/lib/pcb/units";

interface GerberViewerPanelProps {
  unit: UnitMode;
  maskColor: MaskColorId;
  onMaskColorChange: (color: MaskColorId) => void;
  checklist: PreOrderCheckItem[];
  onChecklistChange: (next: PreOrderCheckItem[]) => void;
  externalLayers?: ParsedGerberLayer[] | null;
  onExternalLayersConsumed?: () => void;
}

export function GerberViewerPanel({
  unit,
  maskColor,
  onMaskColorChange,
  checklist,
  onChecklistChange,
  externalLayers,
  onExternalLayersConsumed,
}: GerberViewerPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [layers, setLayers] = useState<ParsedGerberLayer[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [measureMode, setMeasureMode] = useState(false);
  const [measureStart, setMeasureStart] = useState<Vec2 | null>(null);
  const [measureEnd, setMeasureEnd] = useState<Vec2 | null>(null);
  const [cursor, setCursor] = useState<Vec2>({ x: 0, y: 0 });
  const [activeNet, setActiveNet] = useState<string | null>(null);
  const [viewport, setViewport] = useState<Viewport>({ cx: 15, cy: 10, zoom: 18 });
  const dragRef = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  const combinedBBox = useMemo(() => {
    let b = bboxEmpty();
    for (const l of layers) {
      if (l.primitives.length === 0) continue;
      b = bboxUnion(b, l.bbox);
    }
    return Number.isFinite(b.minX) ? b : { minX: 0, minY: 0, maxX: 30, maxY: 20 };
  }, [layers]);

  const drillTable = useMemo(() => {
    const map = new Map<string, { diameterMm: number; count: number; plated: boolean }>();
    for (const l of layers) {
      for (const d of l.drills) {
        const key = `${d.diameterMm.toFixed(3)}:${d.plated ? "P" : "N"}`;
        const prev = map.get(key) ?? { diameterMm: d.diameterMm, count: 0, plated: d.plated };
        prev.count += d.count;
        map.set(key, prev);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.diameterMm - b.diameterMm);
  }, [layers]);

  const allNets = useMemo(() => {
    const s = new Set<string>();
    for (const l of layers) for (const n of l.nets) s.add(n);
    return Array.from(s).sort();
  }, [layers]);

  const fitView = useCallback(
    (targetLayers?: ParsedGerberLayer[]) => {
      const canvas = canvasRef.current;
      const w = canvas?.clientWidth || 800;
      const h = canvas?.clientHeight || 520;
      const src = targetLayers ?? layers;
      let b = bboxEmpty();
      for (const l of src) {
        if (l.primitives.length > 0) b = bboxUnion(b, l.bbox);
      }
      if (Number.isFinite(b.minX)) {
        setViewport(fitViewportToBBox(b, w, h, 0.78));
      }
    },
    [layers]
  );

  // Consume external layers asynchronously via microtask (e.g. round-trip from Export Manufacturing Package)
  useEffect(() => {
    if (!externalLayers || externalLayers.length === 0) return;
    const t = window.setTimeout(() => {
      setLayers(externalLayers);
      setErrors([]);
      fitView(externalLayers);
      onExternalLayersConsumed?.();
    }, 0);
    return () => window.clearTimeout(t);
  }, [externalLayers, fitView, onExternalLayersConsumed]);

  const loadFromZipBuffer = useCallback(
    async (buf: ArrayBuffer) => {
      setLoading(true);
      setErrors([]);
      try {
        const zip = await JSZip.loadAsync(buf);
        const parsed: ParsedGerberLayer[] = [];
        const errs: string[] = [];
        const entries = Object.entries(zip.files).filter(([, f]) => !f.dir);
        for (const [name, entry] of entries) {
          const lower = name.toLowerCase();
          if (lower.endsWith(".csv") || lower.endsWith(".md") || lower.endsWith(".json") || lower.startsWith("__macosx")) {
            continue;
          }
          const text = await entry.async("string");
          const layer = parseManufacturingFile(text, name.split("/").pop() || name);
          if (layer.warnings.length > 0 && layer.primitives.length === 0) {
            errs.push(`${name}: ${layer.warnings.join(" ")}`);
          } else {
            parsed.push(layer);
          }
        }
        if (parsed.length === 0) {
          setErrors(errs.length ? errs : ["No valid Gerber or Excellon files found inside ZIP."]);
        } else {
          setLayers(parsed);
          setErrors(errs);
          fitView(parsed);
        }
      } catch (err) {
        setErrors([`Could not read ZIP file: ${err instanceof Error ? err.message : String(err)}`]);
      } finally {
        setLoading(false);
      }
    },
    [fitView]
  );

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLoading(true);
    setErrors([]);
    try {
      if (fileList.length === 1 && fileList[0]!.name.toLowerCase().endsWith(".zip")) {
        const buf = await fileList[0]!.arrayBuffer();
        await loadFromZipBuffer(buf);
        return;
      }
      const parsed: ParsedGerberLayer[] = [];
      const errs: string[] = [];
      for (const file of Array.from(fileList)) {
        if (file.name.toLowerCase().endsWith(".zip")) {
          const buf = await file.arrayBuffer();
          await loadFromZipBuffer(buf);
          return;
        }
        const text = await file.text();
        const layer = parseManufacturingFile(text, file.name);
        if (layer.warnings.length > 0 && layer.primitives.length === 0) {
          errs.push(`${file.name}: ${layer.warnings.join(" ")}`);
        } else {
          parsed.push(layer);
        }
      }
      setLayers((prev) => [...prev, ...parsed]);
      setErrors(errs);
      if (parsed.length > 0) fitView(parsed);
    } catch (err) {
      setErrors([`File load failed: ${err instanceof Error ? err.message : String(err)}`]);
    } finally {
      setLoading(false);
    }
  };

  const loadSampleZip = async () => {
    setLoading(true);
    setErrors([]);
    try {
      const res = await fetch("/samples/pcb/led-breakout-sample.zip");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buf = await res.arrayBuffer();
      await loadFromZipBuffer(buf);
    } catch (err) {
      setErrors([`Failed to load sample Gerber zip: ${err instanceof Error ? err.message : String(err)}`]);
      setLoading(false);
    }
  };

  // Render Gerber layers onto Canvas2D
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 800;
    const height = canvas.clientHeight || 520;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#080b10";
    ctx.fillRect(0, 0, width, height);

    // Subtle substrate backdrop using combinedBBox & mask color
    if (layers.length > 0) {
      ctx.save();
      ctx.translate(width / 2, height / 2);
      if (flipped) ctx.scale(-1, 1);
      ctx.scale(viewport.zoom, viewport.zoom);
      ctx.translate(-viewport.cx, -viewport.cy);

      const bw = combinedBBox.maxX - combinedBBox.minX;
      const bh = combinedBBox.maxY - combinedBBox.minY;
      ctx.fillStyle = MASK_COLORS[maskColor].hex;
      ctx.fillRect(combinedBBox.minX, combinedBBox.minY, bw, bh);

      const order: GerberLayerRole[] = [
        "bottom_copper",
        "bottom_mask",
        "bottom_silk",
        "inner_copper",
        "top_copper",
        "top_mask",
        "top_silk",
        "top_paste",
        "bottom_paste",
        "outline",
        "drill_pth",
        "drill_npth",
        "drill",
        "unknown",
      ];
      const sorted = layers
        .filter((l) => l.visible)
        .slice()
        .sort((a, b) => order.indexOf(a.role) - order.indexOf(b.role));

      for (const layer of sorted) {
        ctx.save();
        ctx.globalAlpha = layer.opacity;
        for (const p of layer.primitives) {
          const isHighlighted = activeNet && "net" in p && p.net === activeNet;
          const drawColor = isHighlighted ? "#fde047" : layer.color;
          ctx.strokeStyle = drawColor;
          ctx.fillStyle = drawColor;

          if (p.kind === "line") {
            ctx.lineWidth = Math.max(p.width, 1 / viewport.zoom);
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(p.x1, p.y1);
            ctx.lineTo(p.x2, p.y2);
            ctx.stroke();
          } else if (p.kind === "flash") {
            const { width: aw, height: ah, shape } = p.aperture;
            if (shape === "C" || shape === "P") {
              ctx.beginPath();
              ctx.arc(p.x, p.y, aw / 2, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.fillRect(p.x - aw / 2, p.y - ah / 2, aw, ah);
            }
          } else if (p.kind === "region" && p.points.length >= 3) {
            ctx.beginPath();
            ctx.moveTo(p.points[0]!.x, p.points[0]!.y);
            for (let i = 1; i < p.points.length; i++) ctx.lineTo(p.points[i]!.x, p.points[i]!.y);
            ctx.closePath();
            ctx.fill();
          } else if (p.kind === "drill") {
            ctx.fillStyle = "#080b10";
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.diameter / 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = p.plated ? "#eab308" : "#cbd5e1";
            ctx.lineWidth = Math.max(0.08, 1 / viewport.zoom);
            ctx.stroke();
          }
        }
        ctx.restore();
      }

      // Measure overlay
      if (measureStart && measureEnd) {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2 / viewport.zoom;
        ctx.beginPath();
        ctx.moveTo(measureStart.x, measureStart.y);
        ctx.lineTo(measureEnd.x, measureEnd.y);
        ctx.stroke();
      }
      ctx.restore();
    }
  }, [layers, viewport, flipped, maskColor, combinedBBox, measureStart, measureEnd, activeNet]);

  const toWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const effSx = flipped ? rect.width - sx : sx;
    return screenToWorld(viewport, effSx, sy, rect.width, rect.height);
  };

  const boardW = Math.max(0, combinedBBox.maxX - combinedBBox.minX);
  const boardH = Math.max(0, combinedBBox.maxY - combinedBBox.minY);
  const measuredDist = measureStart && measureEnd ? dist(measureStart, measureEnd) : null;

  return (
    <div className="grid gap-3 lg:grid-cols-[270px_minmax(0,1fr)_280px]" data-testid="pcb-gerber-workspace">
      {/* Left: Open files & Layer list */}
      <aside className="space-y-3 rounded-2xl border border-border bg-surface p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">Gerber / Drill Files</span>
          <label
            className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-fg hover:opacity-90"
            data-testid="pcb-gerber-upload-btn"
          >
            <Upload className="h-3 w-3" /> Open
            <input
              type="file"
              multiple
              accept=".zip,.gbr,.gtl,.gbl,.gts,.gbs,.gto,.gbo,.gtp,.gbp,.gm1,.gko,.g1,.g2,.drl,.xln,.exc,.txt"
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
              data-testid="pcb-gerber-file-input"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={loadSampleZip}
          disabled={loading}
          data-testid="pcb-gerber-load-sample"
          className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-border bg-surface-2 px-3 py-2 font-medium hover:border-primary/60"
        >
          <FileArchive className="h-3.5 w-3.5 text-accent" />
          {loading ? "Loading…" : "Open Real Sample ZIP"}
        </button>

        {errors.length > 0 && (
          <div className="space-y-1 rounded-xl border border-danger/40 bg-danger/10 p-2 text-[11px] text-danger" data-testid="pcb-gerber-errors">
            {errors.map((e, idx) => (
              <div key={idx} className="flex items-start gap-1.5">
                <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                <span>{e}</span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2 border-t border-border pt-2">
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted">
            <span>Layers ({layers.length})</span>
            {layers.length > 0 && (
              <button
                type="button"
                onClick={() => setLayers([])}
                className="text-muted hover:text-text"
                data-testid="pcb-gerber-clear"
              >
                Clear
              </button>
            )}
          </div>
          {layers.length === 0 ? (
            <p className="text-[11px] text-muted">No files loaded yet. Open a Gerber ZIP or load the real sample.</p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {layers.map((layer) => (
                <div key={layer.id} className="rounded-lg border border-border bg-surface-2/60 p-2 space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setLayers((prev) =>
                          prev.map((l) => (l.id === layer.id ? { ...l, visible: !l.visible } : l))
                        )
                      }
                      className="inline-flex items-center gap-1.5 truncate font-medium"
                      data-testid={`pcb-gerber-layer-toggle-${layer.role}`}
                    >
                      {layer.visible ? <Eye className="h-3.5 w-3.5 shrink-0" /> : <EyeOff className="h-3.5 w-3.5 shrink-0 opacity-40" />}
                      <span className="truncate">{layer.filename}</span>
                    </button>
                    <input
                      type="color"
                      value={layer.color}
                      aria-label={`Color for ${layer.filename}`}
                      onChange={(e) =>
                        setLayers((prev) =>
                          prev.map((l) => (l.id === layer.id ? { ...l, color: e.target.value } : l))
                        )
                      }
                      className="h-4 w-5 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                  </div>
                  <select
                    value={layer.role}
                    onChange={(e) =>
                      setLayers((prev) =>
                        prev.map((l) => (l.id === layer.id ? { ...l, role: e.target.value as GerberLayerRole } : l))
                      )
                    }
                    className="w-full rounded border border-border bg-bg px-1.5 py-0.5 text-[10px]"
                    aria-label={`Role for ${layer.filename}`}
                  >
                    {(Object.keys(GERBER_ROLE_LABELS) as GerberLayerRole[]).map((role) => (
                      <option key={role} value={role}>
                        {GERBER_ROLE_LABELS[role]}
                      </option>
                    ))}
                  </select>
                  <input
                    type="range"
                    min="0.1"
                    max="1"
                    step="0.05"
                    value={layer.opacity}
                    onChange={(e) =>
                      setLayers((prev) =>
                        prev.map((l) => (l.id === layer.id ? { ...l, opacity: Number(e.target.value) } : l))
                      )
                    }
                    className="w-full accent-primary"
                    aria-label={`Opacity for ${layer.filename}`}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* Center: Canvas */}
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFlipped((v) => !v)}
              data-testid="pcb-gerber-flip"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${flipped ? "border-primary bg-primary/15 text-primary" : "border-border"}`}
            >
              <FlipHorizontal2 className="h-3.5 w-3.5" /> {flipped ? "Bottom View" : "Top View"}
            </button>
            <button
              type="button"
              onClick={() => {
                setMeasureMode((v) => !v);
                setMeasureStart(null);
                setMeasureEnd(null);
              }}
              data-testid="pcb-gerber-measure"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${measureMode ? "border-accent bg-accent/15 text-accent" : "border-border"}`}
            >
              <Ruler className="h-3.5 w-3.5" /> Measure
            </button>
            <button
              type="button"
              onClick={() => fitView()}
              data-testid="pcb-gerber-fit"
              className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1"
            >
              <Maximize2 className="h-3.5 w-3.5" /> Fit
            </button>
            <select
              value={maskColor}
              onChange={(e) => onMaskColorChange(e.target.value as MaskColorId)}
              data-testid="pcb-gerber-mask-color"
              className="rounded-full border border-border bg-bg px-2.5 py-1 text-[11px]"
              aria-label="Solder mask color"
            >
              {(Object.keys(MASK_COLORS) as MaskColorId[]).map((c) => (
                <option key={c} value={c}>
                  Mask: {MASK_COLORS[c].label}
                </option>
              ))}
            </select>
          </div>
          <div className="font-mono text-[11px] text-muted" data-testid="pcb-gerber-board-size">
            {layers.length > 0 ? (
              <>
                {formatCoord(boardW, unit, false)} × {formatCoord(boardH, unit)}
                {measuredDist !== null && (
                  <span className="ml-2 text-accent">Δ {formatCoord(measuredDist, unit)}</span>
                )}
              </>
            ) : (
              "No board loaded"
            )}
          </div>
        </div>

        <div className="relative h-[500px] overflow-hidden rounded-2xl border border-border bg-[#080b10]">
          <canvas
            ref={canvasRef}
            className={`h-full w-full ${measureMode ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
            data-testid="pcb-gerber-canvas"
            onWheel={(e) => {
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
              setViewport((vp) =>
                zoomAtScreenPoint(vp, factor, e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height)
              );
            }}
            onPointerDown={(e) => {
              if (measureMode) {
                const pt = toWorld(e.clientX, e.clientY);
                if (!measureStart || measureEnd) {
                  setMeasureStart(pt);
                  setMeasureEnd(pt);
                } else {
                  setMeasureEnd(pt);
                }
                return;
              }
              e.currentTarget.setPointerCapture(e.pointerId);
              dragRef.current = { x: e.clientX, y: e.clientY, cx: viewport.cx, cy: viewport.cy };
            }}
            onPointerMove={(e) => {
              const pt = toWorld(e.clientX, e.clientY);
              setCursor(pt);
              if (measureMode && measureStart && e.buttons === 1) {
                setMeasureEnd(pt);
                return;
              }
              if (dragRef.current) {
                const dx = (e.clientX - dragRef.current.x) / viewport.zoom;
                const dy = (e.clientY - dragRef.current.y) / viewport.zoom;
                setViewport((vp) => ({
                  ...vp,
                  cx: dragRef.current!.cx + (flipped ? dx : -dx),
                  cy: dragRef.current!.cy - dy,
                }));
              }
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
          />
          {layers.length === 0 && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-xs text-slate-400">
              <FileArchive className="h-8 w-8 text-slate-500" />
              <div className="font-medium text-slate-200">Open a real Gerber ZIP or individual .gbr / .drl files</div>
              <div>No hard-coded fake preview is shown. Click &ldquo;Open Real Sample ZIP&rdquo; to load the CC0 sample set.</div>
            </div>
          )}
          <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-black/70 px-2 py-0.5 font-mono text-[10px] text-slate-300">
            X {formatCoord(cursor.x, unit)} · Y {formatCoord(cursor.y, unit)}
          </div>
        </div>
      </div>

      {/* Right: Drill Table, X2 Nets, Pre-order Checklist */}
      <aside className="space-y-3 rounded-2xl border border-border bg-surface p-3 text-xs">
        <div>
          <div className="mb-1.5 font-semibold">Drill Table</div>
          {drillTable.length === 0 ? (
            <div className="text-[11px] text-muted">No Excellon drills loaded.</div>
          ) : (
            <table className="w-full text-[11px]" data-testid="pcb-gerber-drill-table">
              <thead>
                <tr className="border-b border-border text-left text-muted">
                  <th className="py-1">Size</th>
                  <th className="py-1">Type</th>
                  <th className="py-1 text-right">Count</th>
                </tr>
              </thead>
              <tbody>
                {drillTable.map((d, idx) => (
                  <tr key={idx} className="border-b border-border/50 font-mono">
                    <td className="py-1">{formatCoord(d.diameterMm, unit)}</td>
                    <td className="py-1">{d.plated ? "PTH" : "NPTH"}</td>
                    <td className="py-1 text-right">{d.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {allNets.length > 0 && (
          <div className="border-t border-border pt-2">
            <div className="mb-1 font-semibold">X2 Net Names</div>
            <div className="flex flex-wrap gap-1">
              {allNets.map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setActiveNet((prev) => (prev === n ? null : n))}
                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${
                    activeNet === n ? "border-accent bg-accent/20 text-accent" : "border-border"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="border-t border-border pt-2 space-y-2">
          <div className="font-semibold">Pre-order Checklist</div>
          <div className="space-y-1.5">
            {checklist.map((item) => (
              <label key={item.id} className="flex items-start gap-2 text-[11px]">
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() =>
                    onChecklistChange(
                      checklist.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x))
                    )
                  }
                  data-testid={`pcb-checklist-${item.id}`}
                />
                <span className={item.done ? "line-through text-muted" : ""}>{item.label}</span>
              </label>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
