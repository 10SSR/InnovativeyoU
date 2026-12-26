"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  MousePointer2,
  Plus,
  RefreshCw,
  RotateCw,
  Tag,
  Trash2,
  Waypoints,
  Zap,
} from "lucide-react";
import { FOOTPRINT_LIBRARY } from "@/lib/pcb/footprints";
import {
  annotateSchematic,
  buildSchematicBom,
  buildSchematicNetlist,
  getSchPinWorldPos,
  runErc,
} from "@/lib/pcb/netlist";
import { dist, rotatePoint, type Vec2 } from "@/lib/pcb/geometry";
import { drawGrid, screenToWorld, type Viewport, zoomAtScreenPoint } from "@/lib/pcb/renderer";
import { getSymbolDef, SYMBOL_LIBRARY } from "@/lib/pcb/symbols";
import type { ErcIssue, SchematicSheet, SchSymbol } from "@/lib/pcb/types";
import { formatCoord, snapMm, type UnitMode } from "@/lib/pcb/units";

type SchTool = "select" | "place" | "wire" | "label" | "noconnect";

interface SchematicPanelProps {
  sheet: SchematicSheet;
  unit: UnitMode;
  onChange: (next: SchematicSheet, label: string) => void;
  onUpdatePcb: () => void;
  onCrossProbeRef?: (ref: string) => void;
  highlightedRef?: string | null;
}

export function SchematicPanel({
  sheet,
  unit,
  onChange,
  onUpdatePcb,
  onCrossProbeRef,
  highlightedRef,
}: SchematicPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<SchTool>("select");
  const [placeKey, setPlaceKey] = useState<string>("Resistor");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [wireStart, setWireStart] = useState<Vec2 | null>(null);
  const [labelText, setLabelText] = useState("VCC");
  const [ercIssues, setErcIssues] = useState<ErcIssue[]>([]);
  const [ercRan, setErcRan] = useState(false);
  const [cursor, setCursor] = useState<Vec2>({ x: 0, y: 0 });
  const [viewport, setViewport] = useState<Viewport>({ cx: 28, cy: 20, zoom: 12 });
  const [symbolQuery, setSymbolQuery] = useState("");
  const dragSymRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const panRef = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  const gridMm = 1.27;
  const netlist = useMemo(() => buildSchematicNetlist(sheet), [sheet]);
  const bom = useMemo(() => buildSchematicBom(sheet), [sheet]);
  const selectedSym = sheet.symbols.find((s) => s.id === selectedId) ?? null;

  const filteredSymbols = useMemo(() => {
    const q = symbolQuery.trim().toLowerCase();
    if (!q) return SYMBOL_LIBRARY;
    return SYMBOL_LIBRARY.filter((s) => s.name.toLowerCase().includes(q) || s.category.toLowerCase().includes(q));
  }, [symbolQuery]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "a" || e.key === "A") setTool("place");
      else if (e.key === "w" || e.key === "W") setTool("wire");
      else if (e.key === "l" || e.key === "L") setTool("label");
      else if (e.key === "Escape") {
        setTool("select");
        setWireStart(null);
      } else if ((e.key === "r" || e.key === "R") && selectedId) {
        onChange(
          {
            ...sheet,
            symbols: sheet.symbols.map((s) =>
              s.id === selectedId ? { ...s, rotation: (s.rotation + 90) % 360 } : s
            ),
          },
          "Rotate symbol"
        );
      } else if (e.key === "Delete" && selectedId) {
        onChange(
          { ...sheet, symbols: sheet.symbols.filter((s) => s.id !== selectedId) },
          "Delete symbol"
        );
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, sheet, onChange]);

  // Render canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 800;
    const height = canvas.clientHeight || 500;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#0a0e14";
    ctx.fillRect(0, 0, width, height);

    drawGrid(ctx, viewport, width, height, gridMm, "rgba(148,163,184,0.18)");

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(viewport.zoom, viewport.zoom);
    ctx.translate(-viewport.cx, -viewport.cy);

    // Wires
    ctx.strokeStyle = "#22c55e";
    ctx.lineWidth = Math.max(0.25, 2 / viewport.zoom);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const w of sheet.wires) {
      if (w.points.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(w.points[0]!.x, w.points[0]!.y);
      for (let i = 1; i < w.points.length; i++) ctx.lineTo(w.points[i]!.x, w.points[i]!.y);
      ctx.stroke();
    }

    // Active wire preview
    if (wireStart) {
      ctx.strokeStyle = "#fde047";
      ctx.setLineDash([0.8, 0.6]);
      ctx.beginPath();
      ctx.moveTo(wireStart.x, wireStart.y);
      ctx.lineTo(cursor.x, wireStart.y);
      ctx.lineTo(cursor.x, cursor.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Symbols
    for (const sym of sheet.symbols) {
      const def = getSymbolDef(sym.symbolKey);
      if (!def) continue;
      const isSel = sym.id === selectedId || (highlightedRef && sym.ref === highlightedRef);
      ctx.save();
      ctx.translate(sym.x, sym.y);
      ctx.rotate((sym.rotation * Math.PI) / 180);
      if (sym.mirrorX) ctx.scale(-1, 1);

      ctx.strokeStyle = isSel ? "#fde047" : "#f8fafc";
      ctx.fillStyle = isSel ? "#fde047" : "#f8fafc";
      ctx.lineWidth = Math.max(0.22, 1.8 / viewport.zoom);

      for (const g of def.graphics) {
        if (g.kind === "rect" && g.x !== undefined && g.y !== undefined && g.w && g.h) {
          if (g.fill) ctx.fillRect(g.x, g.y, g.w, g.h);
          else ctx.strokeRect(g.x, g.y, g.w, g.h);
        } else if (g.kind === "circle" && g.x !== undefined && g.y !== undefined && g.r) {
          ctx.beginPath();
          ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2);
          ctx.stroke();
        } else if ((g.kind === "line" || g.kind === "polyline") && g.points && g.points.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(g.points[0]!.x, g.points[0]!.y);
          for (let i = 1; i < g.points.length; i++) ctx.lineTo(g.points[i]!.x, g.points[i]!.y);
          ctx.stroke();
        }
      }

      // Pin endpoints
      ctx.fillStyle = "#38bdf8";
      for (const pin of def.pins) {
        ctx.beginPath();
        ctx.arc(pin.x, pin.y, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Ref & value labels
      ctx.fillStyle = isSel ? "#fde047" : "#e2e8f0";
      ctx.font = "1.7px ui-monospace, monospace";
      ctx.fillText(sym.ref, sym.x - 2.4, sym.y - 3.6);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "1.4px ui-monospace, monospace";
      ctx.fillText(sym.value, sym.x - 2.4, sym.y + 4.8);
    }

    // Net labels
    for (const l of sheet.labels) {
      ctx.fillStyle = "#fbbf24";
      ctx.font = "1.8px ui-monospace, monospace";
      ctx.fillText(l.name, l.x + 0.6, l.y - 0.5);
      ctx.beginPath();
      ctx.arc(l.x, l.y, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // No-connect flags
    ctx.strokeStyle = "#60a5fa";
    ctx.lineWidth = 0.25;
    for (const nc of sheet.noConnects) {
      ctx.beginPath();
      ctx.moveTo(nc.x - 0.6, nc.y - 0.6);
      ctx.lineTo(nc.x + 0.6, nc.y + 0.6);
      ctx.moveTo(nc.x + 0.6, nc.y - 0.6);
      ctx.lineTo(nc.x - 0.6, nc.y + 0.6);
      ctx.stroke();
    }

    // ERC markers
    for (const issue of ercIssues) {
      ctx.strokeStyle = issue.severity === "error" ? "#ef4444" : "#f59e0b";
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      ctx.arc(issue.x, issue.y, 1.3, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }, [sheet, viewport, selectedId, wireStart, cursor, ercIssues, highlightedRef]);

  const toWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const raw = screenToWorld(viewport, clientX - rect.left, clientY - rect.top, rect.width, rect.height);
    return { x: snapMm(raw.x, gridMm), y: snapMm(raw.y, gridMm) };
  };

  const snapToPin = (pt: Vec2): Vec2 => {
    for (const sym of sheet.symbols) {
      const def = getSymbolDef(sym.symbolKey);
      if (!def) continue;
      for (const pin of def.pins) {
        const p = getSchPinWorldPos(sym, pin);
        if (dist(p, pt) <= 1.1) return p;
      }
    }
    return pt;
  };

  const exportBomCsv = () => {
    const csv = [
      "References,Value,Footprint,Quantity",
      ...bom.map((r) => `"${r.references.join(" ")}","${r.value}","${r.footprint}",${r.qty}`),
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "schematic-bom.csv";
    a.click();
  };

  const updateSelected = (patch: Partial<SchSymbol>) => {
    if (!selectedId) return;
    onChange(
      { ...sheet, symbols: sheet.symbols.map((s) => (s.id === selectedId ? { ...s, ...patch } : s)) },
      "Edit symbol"
    );
  };

  const addSymbolQuick = (key: string) => {
    setPlaceKey(key);
    setTool("place");
  };

  void rotatePoint;

  return (
    <div className="grid gap-3 lg:grid-cols-[240px_minmax(0,1fr)_270px]" data-testid="pcb-schematic-workspace">
      {/* Left: Tools & Symbol Library */}
      <aside className="space-y-3 rounded-2xl border border-border bg-surface p-3 text-xs">
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { id: "select" as const, label: "Select", icon: MousePointer2 },
            { id: "place" as const, label: "Symbol (A)", icon: Plus },
            { id: "wire" as const, label: "Wire (W)", icon: Waypoints },
            { id: "label" as const, label: "Label (L)", icon: Tag },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                setTool(t.id);
                setWireStart(null);
              }}
              data-testid={`pcb-sch-tool-${t.id}`}
              className={`inline-flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium ${
                tool === t.id ? "border-primary bg-primary/15 text-primary" : "border-border hover:bg-surface-2"
              }`}
            >
              <t.icon className="h-3.5 w-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {tool === "label" && (
          <input
            type="text"
            value={labelText}
            onChange={(e) => setLabelText(e.target.value)}
            placeholder="Net label (e.g. VCC)"
            className="w-full rounded-lg border border-border bg-bg px-2 py-1 font-mono text-[11px]"
            data-testid="pcb-sch-label-input"
          />
        )}

        <div className="border-t border-border pt-2 space-y-1.5">
          <div className="font-semibold text-[11px] text-muted">Symbol Library ({SYMBOL_LIBRARY.length})</div>
          <input
            type="text"
            value={symbolQuery}
            onChange={(e) => setSymbolQuery(e.target.value)}
            placeholder="Search symbols…"
            className="w-full rounded-lg border border-border bg-bg px-2 py-1 text-[11px]"
          />
          <div className="max-h-60 space-y-1 overflow-y-auto pr-1">
            {filteredSymbols.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => addSymbolQuick(s.key)}
                data-testid={`pcb-sch-sym-${s.key}`}
                className={`flex w-full items-center justify-between rounded-lg border px-2 py-1 text-left text-[11px] ${
                  placeKey === s.key && tool === "place"
                    ? "border-primary bg-primary/15 text-primary"
                    : "border-border/60 hover:bg-surface-2"
                }`}
              >
                <span className="truncate">{s.name}</span>
                <span className="text-[10px] text-muted">{s.refPrefix}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="border-t border-border pt-2 space-y-1.5">
          <button
            type="button"
            onClick={() => onChange(annotateSchematic(sheet), "Annotate schematic")}
            data-testid="pcb-sch-annotate"
            className="flex w-full items-center justify-center gap-1 rounded-lg border border-border px-2 py-1.5 font-medium hover:bg-surface-2"
          >
            <Zap className="h-3.5 w-3.5" /> Annotate Refs
          </button>
          <button
            type="button"
            onClick={() => {
              setErcIssues(runErc(sheet));
              setErcRan(true);
            }}
            data-testid="pcb-sch-run-erc"
            className="flex w-full items-center justify-center gap-1 rounded-lg border border-border px-2 py-1.5 font-medium hover:bg-surface-2"
          >
            <CheckCircle2 className="h-3.5 w-3.5" /> Run ERC
          </button>
          <button
            type="button"
            onClick={onUpdatePcb}
            data-testid="pcb-sch-update-pcb"
            className="flex w-full items-center justify-center gap-1 rounded-lg bg-primary px-2 py-1.5 font-medium text-primary-fg hover:opacity-90"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Update PCB
          </button>
        </div>
      </aside>

      {/* Center: Schematic Canvas */}
      <div className="flex flex-col gap-2">
        <div className="relative h-[500px] overflow-hidden rounded-2xl border border-border bg-[#0a0e14]">
          <canvas
            ref={canvasRef}
            className="h-full w-full cursor-crosshair"
            data-testid="pcb-sch-canvas"
            onWheel={(e) => {
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
              setViewport((vp) =>
                zoomAtScreenPoint(vp, factor, e.clientX - rect.left, e.clientY - rect.top, rect.width, rect.height)
              );
            }}
            onPointerDown={(e) => {
              const pt = toWorld(e.clientX, e.clientY);
              if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
                panRef.current = { x: e.clientX, y: e.clientY, cx: viewport.cx, cy: viewport.cy };
                return;
              }
              if (tool === "place") {
                const def = getSymbolDef(placeKey);
                if (!def) return;
                const newSym: SchSymbol = {
                  id: `sym_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
                  symbolKey: def.key,
                  ref: `${def.refPrefix}?`,
                  value: def.defaultValue,
                  footprint: def.defaultFootprint,
                  x: pt.x,
                  y: pt.y,
                  rotation: 0,
                };
                onChange({ ...sheet, symbols: [...sheet.symbols, newSym] }, `Place ${def.name}`);
                setSelectedId(newSym.id);
                return;
              }
              if (tool === "label") {
                onChange(
                  {
                    ...sheet,
                    labels: [
                      ...sheet.labels,
                      { id: `lbl_${Date.now().toString(36)}`, name: labelText.trim() || "NET", x: pt.x, y: pt.y },
                    ],
                  },
                  "Place net label"
                );
                return;
              }
              if (tool === "wire") {
                const snapped = snapToPin(pt);
                if (!wireStart) {
                  setWireStart(snapped);
                } else {
                  const pts =
                    Math.abs(snapped.x - wireStart.x) > 0.01 && Math.abs(snapped.y - wireStart.y) > 0.01
                      ? [wireStart, { x: snapped.x, y: wireStart.y }, snapped]
                      : [wireStart, snapped];
                  onChange(
                    { ...sheet, wires: [...sheet.wires, { id: `w_${Date.now().toString(36)}`, points: pts }] },
                    "Add wire"
                  );
                  setWireStart(null);
                }
                return;
              }
              // Select / drag symbol
              const hit = sheet.symbols.find((s) => dist(s, pt) <= 4.5);
              if (hit) {
                setSelectedId(hit.id);
                onCrossProbeRef?.(hit.ref);
                dragSymRef.current = { id: hit.id, dx: pt.x - hit.x, dy: pt.y - hit.y };
              } else {
                setSelectedId(null);
                panRef.current = { x: e.clientX, y: e.clientY, cx: viewport.cx, cy: viewport.cy };
              }
            }}
            onPointerMove={(e) => {
              const pt = toWorld(e.clientX, e.clientY);
              setCursor(snapToPin(pt));
              if (dragSymRef.current) {
                const { id, dx, dy } = dragSymRef.current;
                onChange(
                  {
                    ...sheet,
                    symbols: sheet.symbols.map((s) =>
                      s.id === id ? { ...s, x: pt.x - dx, y: pt.y - dy } : s
                    ),
                  },
                  "Move symbol"
                );
              } else if (panRef.current) {
                const dx = (e.clientX - panRef.current.x) / viewport.zoom;
                const dy = (e.clientY - panRef.current.y) / viewport.zoom;
                setViewport((vp) => ({ ...vp, cx: panRef.current!.cx - dx, cy: panRef.current!.cy - dy }));
              }
            }}
            onPointerUp={() => {
              dragSymRef.current = null;
              panRef.current = null;
            }}
          />
          <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-black/70 px-2 py-0.5 font-mono text-[10px] text-slate-300">
            X {formatCoord(cursor.x, unit)} · Y {formatCoord(cursor.y, unit)} · Nets: {netlist.nets.length}
          </div>
        </div>
      </div>

      {/* Right: Properties, ERC & BOM */}
      <aside className="space-y-3 rounded-2xl border border-border bg-surface p-3 text-xs">
        <div>
          <div className="mb-1.5 font-semibold">Properties</div>
          {selectedSym ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-1.5">
                <label className="space-y-0.5 text-[10px] text-muted">
                  <span>Ref</span>
                  <input
                    value={selectedSym.ref}
                    onChange={(e) => updateSelected({ ref: e.target.value })}
                    className="w-full rounded border border-border bg-bg px-2 py-1 font-mono text-xs text-text"
                  />
                </label>
                <label className="space-y-0.5 text-[10px] text-muted">
                  <span>Value</span>
                  <input
                    value={selectedSym.value}
                    onChange={(e) => updateSelected({ value: e.target.value })}
                    className="w-full rounded border border-border bg-bg px-2 py-1 font-mono text-xs text-text"
                  />
                </label>
              </div>
              <label className="block space-y-0.5 text-[10px] text-muted">
                <span>Footprint</span>
                <select
                  value={selectedSym.footprint}
                  onChange={(e) => updateSelected({ footprint: e.target.value })}
                  className="w-full rounded border border-border bg-bg px-2 py-1 text-[11px] text-text"
                >
                  <option value="">None</option>
                  {FOOTPRINT_LIBRARY.map((fp) => (
                    <option key={fp.key} value={fp.key}>
                      {fp.name} ({fp.key})
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => updateSelected({ rotation: (selectedSym.rotation + 90) % 360 })}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border py-1 hover:bg-surface-2"
                >
                  <RotateCw className="h-3 w-3" /> Rotate
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onChange(
                      { ...sheet, symbols: sheet.symbols.filter((s) => s.id !== selectedSym.id) },
                      "Delete symbol"
                    );
                    setSelectedId(null);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-danger/40 py-1 text-danger hover:bg-danger/10"
                >
                  <Trash2 className="h-3 w-3" /> Delete
                </button>
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-muted">Select a symbol to edit its reference, value, or footprint.</div>
          )}
        </div>

        <div className="border-t border-border pt-2">
          <div className="mb-1 font-semibold">ERC Results ({ercIssues.length})</div>
          {!ercRan ? (
            <div className="text-[11px] text-muted">Click &ldquo;Run ERC&rdquo; to check schematic rules.</div>
          ) : ercIssues.length === 0 ? (
            <div className="rounded-lg border border-success/40 bg-success/10 p-2 text-[11px] text-success">
              0 ERC errors or warnings found.
            </div>
          ) : (
            <div className="max-h-36 space-y-1 overflow-y-auto">
              {ercIssues.map((it) => (
                <button
                  key={it.id}
                  type="button"
                  onClick={() => setViewport((vp) => ({ ...vp, cx: it.x, cy: it.y }))}
                  className="block w-full rounded border border-border/60 p-1.5 text-left text-[10px] hover:bg-surface-2"
                >
                  <span className={it.severity === "error" ? "font-semibold text-danger" : "font-semibold text-warning"}>
                    {it.severity.toUpperCase()}
                  </span>{" "}
                  · {it.message}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-border pt-2 space-y-1.5">
          <div className="flex items-center justify-between">
            <span className="font-semibold">BOM ({bom.length})</span>
            <button
              type="button"
              onClick={exportBomCsv}
              className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-[10px] hover:bg-surface-2"
            >
              <Download className="h-3 w-3" /> CSV
            </button>
          </div>
          {bom.length === 0 ? (
            <div className="text-[11px] text-muted">No components yet.</div>
          ) : (
            <div className="max-h-32 space-y-1 overflow-y-auto text-[10px] font-mono">
              {bom.map((row, idx) => (
                <div key={idx} className="flex justify-between gap-2 border-b border-border/40 py-0.5">
                  <span className="truncate">{row.references.join(",")}</span>
                  <span className="text-muted truncate">{row.value}</span>
                  <span>×{row.qty}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
