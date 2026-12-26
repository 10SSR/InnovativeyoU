"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FlipHorizontal2,
  Layers,
  MousePointer2,
  Plus,
  RotateCw,
  Ruler,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Type,
  Waypoints,
} from "lucide-react";
import { runExperimentalAutorouter } from "@/lib/pcb/autorouter";
import { runDrc } from "@/lib/pcb/drc";
import { FOOTPRINT_LIBRARY, getFootprintDef, instantiateFootprint } from "@/lib/pcb/footprints";
import { padWorldPos } from "@/lib/pcb/gerber-writer";
import { dist, route45Elbow, rotatePoint, type Vec2 } from "@/lib/pcb/geometry";
import { buildRatsnest } from "@/lib/pcb/netlist";
import { drawGrid, screenToWorld, type Viewport, zoomAtScreenPoint } from "@/lib/pcb/renderer";
import {
  type DrcIssue,
  LAYER_META,
  type PcbBoard,
  type PcbLayerId,
  type PcbOutlineSeg,
  type PcbTrack,
  type PcbVia,
  type PcbZone,
} from "@/lib/pcb/types";
import { formatCoord, snapMm, type UnitMode } from "@/lib/pcb/units";
import { refillAllZones } from "@/lib/pcb/zones";

type PcbTool = "select" | "route" | "via" | "footprint" | "zone" | "outline_rect" | "text" | "measure";

interface PcbCanvasPanelProps {
  board: PcbBoard;
  unit: UnitMode;
  activeLayer: PcbLayerId;
  gridMm: number;
  trackWidth: number;
  viaSize: number;
  viaDrill: number;
  onActiveLayerChange: (layer: PcbLayerId) => void;
  onChange: (next: PcbBoard, label: string) => void;
  onDrcCountChange: (count: number) => void;
  onOpenExportModal: () => void;
  onCrossProbeRef?: (ref: string) => void;
  highlightedRef?: string | null;
}

const DEFAULT_VIS: Record<PcbLayerId, boolean> = Object.fromEntries(
  (Object.keys(LAYER_META) as PcbLayerId[]).map((k) => [k, LAYER_META[k].defaultVisible])
) as Record<PcbLayerId, boolean>;

export function PcbCanvasPanel({
  board,
  unit,
  activeLayer,
  gridMm,
  trackWidth,
  viaSize,
  viaDrill,
  onActiveLayerChange,
  onChange,
  onDrcCountChange,
  onOpenExportModal,
  onCrossProbeRef,
  highlightedRef,
}: PcbCanvasPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [tool, setTool] = useState<PcbTool>("select");
  const [layerVis, setLayerVis] = useState<Record<PcbLayerId, boolean>>(DEFAULT_VIS);
  const [activeNet, setActiveNet] = useState<string | null>(null);
  const [selectedFpId, setSelectedFpId] = useState<string | null>(null);
  const [placeFpKey, setPlaceFpKey] = useState("R_0805");
  const [routeStart, setRouteStart] = useState<{ pt: Vec2; net: string } | null>(null);
  const [rectStart, setRectStart] = useState<Vec2 | null>(null);
  const [measureStart, setMeasureStart] = useState<Vec2 | null>(null);
  const [measureEnd, setMeasureEnd] = useState<Vec2 | null>(null);
  const [cursor, setCursor] = useState<Vec2>({ x: 0, y: 0 });
  const [viewport, setViewport] = useState<Viewport>({ cx: 15, cy: 10, zoom: 16 });
  const [drcIssues, setDrcIssues] = useState<DrcIssue[]>([]);
  const [drcRan, setDrcRan] = useState(false);
  const [rightTab, setRightTab] = useState<"appearance" | "nets" | "props" | "drc">("appearance");
  const [autorouteMsg, setAutorouteMsg] = useState<string | null>(null);
  const dragFpRef = useRef<{ id: string; dx: number; dy: number } | null>(null);
  const panRef = useRef<{ x: number; y: number; cx: number; cy: number } | null>(null);

  const ratsnest = useMemo(() => buildRatsnest(board), [board]);
  const allNets = useMemo(() => {
    const s = new Set<string>();
    for (const fp of board.footprints) for (const p of fp.pads) if (p.net) s.add(p.net);
    for (const t of board.tracks) if (t.net) s.add(t.net);
    return Array.from(s).sort();
  }, [board]);

  const selectedFp = board.footprints.find((f) => f.id === selectedFpId) ?? null;

  const triggerDrc = useCallback(() => {
    const res = runDrc(board);
    setDrcIssues(res);
    setDrcRan(true);
    setRightTab("drc");
    onDrcCountChange(res.filter((i) => !i.excluded && i.severity === "error").length);
  }, [board, onDrcCountChange]);

  // Keyboard shortcuts matching KiCad
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === "x" || e.key === "X") setTool("route");
      else if (e.key === "v" || e.key === "V") {
        if (tool === "route" && routeStart) {
          const nextLayer: PcbLayerId = activeLayer === "F.Cu" ? "B.Cu" : "F.Cu";
          const via: PcbVia = {
            id: `via_${Date.now().toString(36)}`,
            net: routeStart.net,
            x: cursor.x,
            y: cursor.y,
            size: viaSize,
            drill: viaDrill,
            layers: ["F.Cu", "B.Cu"],
          };
          onChange({ ...board, vias: [...board.vias, via] }, "Place via & switch layer");
          onActiveLayerChange(nextLayer);
          setRouteStart({ pt: cursor, net: routeStart.net });
        } else {
          setTool("via");
        }
      } else if (e.key === "/") {
        onActiveLayerChange(activeLayer === "F.Cu" ? "B.Cu" : "F.Cu");
      } else if (e.key === "b" || e.key === "B") {
        onChange(refillAllZones(board), "Refill zones");
      } else if ((e.key === "r" || e.key === "R") && selectedFpId) {
        onChange(
          {
            ...board,
            footprints: board.footprints.map((fp) =>
              fp.id === selectedFpId ? { ...fp, rotation: (fp.rotation + 90) % 360 } : fp
            ),
          },
          "Rotate footprint"
        );
      } else if ((e.key === "f" || e.key === "F") && selectedFpId) {
        onChange(
          {
            ...board,
            footprints: board.footprints.map((fp) =>
              fp.id === selectedFpId ? { ...fp, side: fp.side === "F" ? "B" : "F" } : fp
            ),
          },
          "Flip footprint"
        );
      } else if (e.key === "Delete" && selectedFpId) {
        onChange(
          { ...board, footprints: board.footprints.filter((fp) => fp.id !== selectedFpId) },
          "Delete footprint"
        );
        setSelectedFpId(null);
      } else if (e.key === "Escape") {
        setTool("select");
        setRouteStart(null);
        setRectStart(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tool, routeStart, activeLayer, cursor, viaSize, viaDrill, board, onChange, onActiveLayerChange, selectedFpId]);

  // Render PCB canvas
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

    drawGrid(ctx, viewport, width, height, gridMm);

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(viewport.zoom, viewport.zoom);
    ctx.translate(-viewport.cx, -viewport.cy);

    // Zones
    for (const z of board.zones) {
      if (!layerVis[z.layer]) continue;
      ctx.save();
      ctx.fillStyle = activeNet === z.net ? "rgba(253,224,71,0.35)" : z.layer === "B.Cu" ? "rgba(59,130,246,0.28)" : "rgba(239,68,68,0.28)";
      ctx.strokeStyle = LAYER_META[z.layer].color;
      ctx.lineWidth = Math.max(0.08, 1 / viewport.zoom);
      for (const poly of z.filledPolygons) {
        if (poly.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(poly[0]!.x, poly[0]!.y);
        for (let i = 1; i < poly.length; i++) ctx.lineTo(poly[i]!.x, poly[i]!.y);
        ctx.closePath();
        ctx.fill();
      }
      if (z.outline.length >= 3) {
        ctx.setLineDash([0.5, 0.5]);
        ctx.beginPath();
        ctx.moveTo(z.outline[0]!.x, z.outline[0]!.y);
        for (let i = 1; i < z.outline.length; i++) ctx.lineTo(z.outline[i]!.x, z.outline[i]!.y);
        ctx.closePath();
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    // Tracks (bottom first, then top)
    const drawTrackLayer = (layer: PcbLayerId) => {
      if (!layerVis[layer]) return;
      for (const t of board.tracks) {
        if (t.layer !== layer) continue;
        ctx.strokeStyle = activeNet && t.net === activeNet ? "#fde047" : LAYER_META[layer].color;
        ctx.lineWidth = t.width;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(t.x1, t.y1);
        ctx.lineTo(t.x2, t.y2);
        ctx.stroke();
      }
    };
    drawTrackLayer("B.Cu");
    drawTrackLayer("F.Cu");

    // Footprints
    for (const fp of board.footprints) {
      const isSel = fp.id === selectedFpId || (highlightedRef && fp.ref === highlightedRef);
      // Courtyard
      if (layerVis["F.CrtYd"] && fp.side === "F") {
        ctx.strokeStyle = isSel ? "#fde047" : "rgba(217,70,239,0.5)";
        ctx.lineWidth = Math.max(0.05, 1 / viewport.zoom);
        const cy = fp.courtyard;
        ctx.save();
        ctx.translate(fp.x, fp.y);
        ctx.rotate((fp.rotation * Math.PI) / 180);
        ctx.strokeRect(cy.minX, cy.minY, cy.maxX - cy.minX, cy.maxY - cy.minY);
        ctx.restore();
      }
      // Silkscreen
      if (layerVis[fp.side === "F" ? "F.SilkS" : "B.SilkS"]) {
        ctx.strokeStyle = isSel ? "#fde047" : LAYER_META[fp.side === "F" ? "F.SilkS" : "B.SilkS"].color;
        ctx.lineWidth = Math.max(0.1, 1.2 / viewport.zoom);
        for (const l of fp.silkLines) {
          const p1 = rotatePoint({ x: fp.side === "B" ? -l.x1 : l.x1, y: l.y1 }, fp.rotation);
          const p2 = rotatePoint({ x: fp.side === "B" ? -l.x2 : l.x2, y: l.y2 }, fp.rotation);
          ctx.beginPath();
          ctx.moveTo(fp.x + p1.x, fp.y + p1.y);
          ctx.lineTo(fp.x + p2.x, fp.y + p2.y);
          ctx.stroke();
        }
        for (const c of fp.silkCircles ?? []) {
          ctx.beginPath();
          ctx.arc(fp.x + c.cx, fp.y + c.cy, c.r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      // Pads
      for (const pad of fp.pads) {
        const pos = padWorldPos(fp, pad);
        const isHi = activeNet && pad.net === activeNet;
        if (pad.type === "np_thru_hole") {
          ctx.fillStyle = "#080b10";
          ctx.strokeStyle = "#94a3b8";
          ctx.lineWidth = 0.1;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, (pad.drill ?? pad.w) / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          continue;
        }
        ctx.fillStyle = isHi ? "#fde047" : pad.type === "thru_hole" ? "#eab308" : fp.side === "B" ? "#3b82f6" : "#ef4444";
        const rot90 = Math.abs(Math.round(fp.rotation)) % 180 === 90;
        const w = rot90 ? pad.h : pad.w;
        const h = rot90 ? pad.w : pad.h;
        if (pad.shape === "circle") {
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, w / 2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(pos.x - w / 2, pos.y - h / 2, w, h);
        }
        if (pad.drill && pad.drill > 0) {
          ctx.fillStyle = "#080b10";
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, pad.drill / 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Ref text (LOD)
      if (viewport.zoom >= 5) {
        ctx.fillStyle = isSel ? "#fde047" : "#f8fafc";
        ctx.font = "1.2px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(fp.ref, fp.x, fp.y - (fp.courtyard.maxY - fp.courtyard.minY) / 2 - 0.5);
        ctx.textAlign = "start";
      }
    }

    // Vias
    for (const v of board.vias) {
      ctx.fillStyle = activeNet === v.net ? "#fde047" : "#cbd5e1";
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.size / 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#080b10";
      ctx.beginPath();
      ctx.arc(v.x, v.y, v.drill / 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ratsnest airwires
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = Math.max(0.04, 1 / viewport.zoom);
    ctx.setLineDash([0.4, 0.4]);
    for (const aw of ratsnest) {
      ctx.beginPath();
      ctx.moveTo(aw.x1, aw.y1);
      ctx.lineTo(aw.x2, aw.y2);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Edge.Cuts outline
    if (layerVis["Edge.Cuts"]) {
      ctx.strokeStyle = LAYER_META["Edge.Cuts"].color;
      ctx.lineWidth = Math.max(0.12, 1.8 / viewport.zoom);
      for (const o of board.outline) {
        if (o.kind === "rect") {
          ctx.strokeRect(Math.min(o.x1, o.x2), Math.min(o.y1, o.y2), Math.abs(o.x2 - o.x1), Math.abs(o.y2 - o.y1));
        } else if (o.kind === "line") {
          ctx.beginPath();
          ctx.moveTo(o.x1, o.y1);
          ctx.lineTo(o.x2, o.y2);
          ctx.stroke();
        }
      }
    }

    // Active route preview (45° elbow)
    if (tool === "route" && routeStart) {
      const pts = route45Elbow(routeStart.pt, cursor);
      ctx.strokeStyle = LAYER_META[activeLayer].color;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = trackWidth;
      ctx.beginPath();
      ctx.moveTo(pts[0]!.x, pts[0]!.y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i]!.x, pts[i]!.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Active outline rect preview
    if (tool === "outline_rect" && rectStart) {
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 0.15;
      ctx.strokeRect(
        Math.min(rectStart.x, cursor.x),
        Math.min(rectStart.y, cursor.y),
        Math.abs(cursor.x - rectStart.x),
        Math.abs(cursor.y - rectStart.y)
      );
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

    // DRC markers
    for (const issue of drcIssues) {
      if (issue.excluded) continue;
      ctx.strokeStyle = issue.severity === "error" ? "#ef4444" : "#f59e0b";
      ctx.lineWidth = Math.max(0.1, 2 / viewport.zoom);
      ctx.beginPath();
      ctx.arc(issue.x, issue.y, 1.0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }, [board, viewport, gridMm, layerVis, activeNet, selectedFpId, highlightedRef, ratsnest, tool, routeStart, cursor, activeLayer, trackWidth, rectStart, measureStart, measureEnd, drcIssues]);

  const toWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const raw = screenToWorld(viewport, clientX - rect.left, clientY - rect.top, rect.width, rect.height);
    return { x: snapMm(raw.x, gridMm), y: snapMm(raw.y, gridMm) };
  };

  const findNearestPad = (pt: Vec2): { pos: Vec2; net: string } | null => {
    let best: { pos: Vec2; net: string; d: number } | null = null;
    for (const fp of board.footprints) {
      for (const pad of fp.pads) {
        const pos = padWorldPos(fp, pad);
        const d = dist(pt, pos);
        if (d <= Math.max(pad.w, pad.h) && (!best || d < best.d)) {
          best = { pos, net: pad.net, d };
        }
      }
    }
    return best ? { pos: best.pos, net: best.net } : null;
  };

  const addGndZone = () => {
    const xs = board.outline.flatMap((o) => [o.x1, o.x2]);
    const ys = board.outline.flatMap((o) => [o.y1, o.y2]);
    const minX = xs.length ? Math.min(...xs) + 0.3 : 1;
    const minY = ys.length ? Math.min(...ys) + 0.3 : 1;
    const maxX = xs.length ? Math.max(...xs) - 0.3 : 29;
    const maxY = ys.length ? Math.max(...ys) - 0.3 : 19;
    const zone: PcbZone = {
      id: `zone_${Date.now().toString(36)}`,
      net: "GND",
      layer: "B.Cu",
      outline: [{ x: minX, y: minY }, { x: maxX, y: minY }, { x: maxX, y: maxY }, { x: minX, y: maxY }],
      clearance: board.setup.rules.minClearance,
      minWidth: 0.25,
      thermalRelief: true,
      thermalGap: 0.25,
      thermalSpokeWidth: 0.35,
      fillMode: "solid",
      priority: 0,
      filledPolygons: [],
    };
    onChange(refillAllZones({ ...board, zones: [...board.zones, zone] }), "Add & fill GND zone");
  };

  const runAutorouter = () => {
    const res = runExperimentalAutorouter(board, 0.5, 2500);
    setAutorouteMsg(
      `Experimental: routed ${res.routedNets.length} net(s), failed ${res.failedNets.length} (${res.addedTracks} tracks, ${res.addedVias} vias, ${res.elapsedMs} ms).`
    );
    if (res.addedTracks > 0 || res.addedVias > 0) {
      onChange(res.board, "Experimental autoroute");
    }
  };

  const measured = measureStart && measureEnd ? dist(measureStart, measureEnd) : null;

  return (
    <div className="grid gap-3 lg:grid-cols-[200px_minmax(0,1fr)_280px]" data-testid="pcb-editor-workspace">
      {/* Left vertical tool toolbar (KiCad-style) */}
      <aside className="space-y-1.5 rounded-2xl border border-border bg-surface p-2.5 text-xs">
        {[
          { id: "select" as const, label: "Select", icon: MousePointer2 },
          { id: "route" as const, label: "Route Track (X)", icon: Waypoints },
          { id: "via" as const, label: "Add Via (V)", icon: Circle },
          { id: "footprint" as const, label: "Place Footprint", icon: Plus },
          { id: "outline_rect" as const, label: "Board Outline", icon: Square },
          { id: "measure" as const, label: "Measure", icon: Ruler },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setTool(item.id);
              setRouteStart(null);
              setRectStart(null);
            }}
            data-testid={`pcb-tool-${item.id}`}
            className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] font-medium ${
              tool === item.id ? "border-primary bg-primary/15 text-primary" : "border-transparent hover:bg-surface-2"
            }`}
          >
            <item.icon className="h-3.5 w-3.5 shrink-0" /> {item.label}
          </button>
        ))}

        {tool === "footprint" && (
          <select
            value={placeFpKey}
            onChange={(e) => setPlaceFpKey(e.target.value)}
            className="w-full rounded-lg border border-border bg-bg px-2 py-1 text-[10px]"
            data-testid="pcb-fp-picker"
          >
            {FOOTPRINT_LIBRARY.map((fp) => (
              <option key={fp.key} value={fp.key}>
                {fp.name}
              </option>
            ))}
          </select>
        )}

        <div className="my-2 border-t border-border" />
        <button
          type="button"
          onClick={addGndZone}
          data-testid="pcb-add-zone"
          className="flex w-full items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-[11px] hover:bg-surface-2"
        >
          <Layers className="h-3.5 w-3.5" /> Add GND Zone
        </button>
        <button
          type="button"
          onClick={() => onChange(refillAllZones(board), "Refill zones")}
          data-testid="pcb-refill-zones"
          className="flex w-full items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-[11px] hover:bg-surface-2"
        >
          <Type className="h-3.5 w-3.5" /> Refill Zones (B)
        </button>
        <button
          type="button"
          onClick={triggerDrc}
          data-testid="pcb-run-drc"
          className="flex w-full items-center gap-2 rounded-lg border border-border px-2.5 py-1.5 text-[11px] font-medium hover:bg-surface-2"
        >
          <ShieldCheck className="h-3.5 w-3.5 text-success" /> Run DRC
        </button>
        <button
          type="button"
          onClick={runAutorouter}
          data-testid="pcb-autoroute"
          className="flex w-full items-center gap-2 rounded-lg border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-[11px] text-warning hover:bg-warning/20"
        >
          <Sparkles className="h-3.5 w-3.5" /> Autoroute (Exp.)
        </button>
        <button
          type="button"
          onClick={onOpenExportModal}
          data-testid="pcb-export-fab"
          className="flex w-full items-center gap-2 rounded-lg bg-primary px-2.5 py-1.5 text-[11px] font-medium text-primary-fg hover:opacity-90"
        >
          <Download className="h-3.5 w-3.5" /> Export Fab ZIP
        </button>
        {autorouteMsg && <p className="pt-1 text-[10px] text-muted">{autorouteMsg}</p>}
      </aside>

      {/* Center: PCB Canvas */}
      <div className="relative h-[520px] overflow-hidden rounded-2xl border border-border bg-[#080b10]">
        <canvas
          ref={canvasRef}
          className={`h-full w-full ${tool === "select" ? "cursor-default" : "cursor-crosshair"}`}
          data-testid="pcb-canvas"
          onWheel={(e) => {
            e.preventDefault();
            const rect = e.currentTarget.getBoundingClientRect();
            const factor = e.deltaY < 0 ? 1.18 : 1 / 1.18;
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
            if (tool === "footprint") {
              const def = getFootprintDef(placeFpKey);
              if (!def) return;
              const fp = instantiateFootprint(def, `U${board.footprints.length + 1}`, def.name, pt.x, pt.y);
              onChange({ ...board, footprints: [...board.footprints, fp] }, `Place ${def.name}`);
              setSelectedFpId(fp.id);
              return;
            }
            if (tool === "via") {
              const pad = findNearestPad(pt);
              const via: PcbVia = {
                id: `via_${Date.now().toString(36)}`,
                net: pad?.net || activeNet || "",
                x: pt.x,
                y: pt.y,
                size: viaSize,
                drill: viaDrill,
                layers: ["F.Cu", "B.Cu"],
              };
              onChange({ ...board, vias: [...board.vias, via] }, "Add via");
              return;
            }
            if (tool === "outline_rect") {
              if (!rectStart) {
                setRectStart(pt);
              } else {
                const seg: PcbOutlineSeg = {
                  id: `out_${Date.now().toString(36)}`,
                  kind: "rect",
                  x1: rectStart.x,
                  y1: rectStart.y,
                  x2: pt.x,
                  y2: pt.y,
                };
                onChange({ ...board, outline: [...board.outline, seg] }, "Draw board outline");
                setRectStart(null);
              }
              return;
            }
            if (tool === "route") {
              const pad = findNearestPad(pt);
              const snapped = pad ? pad.pos : pt;
              if (!routeStart) {
                setRouteStart({ pt: snapped, net: pad?.net || activeNet || "" });
              } else {
                const pts = route45Elbow(routeStart.pt, snapped);
                const newTracks: PcbTrack[] = [];
                for (let i = 1; i < pts.length; i++) {
                  if (dist(pts[i - 1]!, pts[i]!) < 0.01) continue;
                  newTracks.push({
                    id: `tr_${Date.now().toString(36)}_${i}`,
                    net: routeStart.net,
                    layer: activeLayer,
                    x1: pts[i - 1]!.x,
                    y1: pts[i - 1]!.y,
                    x2: pts[i]!.x,
                    y2: pts[i]!.y,
                    width: trackWidth,
                  });
                }
                if (newTracks.length > 0) {
                  onChange({ ...board, tracks: [...board.tracks, ...newTracks] }, "Route track");
                }
                setRouteStart(pad ? null : { pt: snapped, net: routeStart.net });
              }
              return;
            }
            if (tool === "measure") {
              if (!measureStart || measureEnd) {
                setMeasureStart(pt);
                setMeasureEnd(pt);
              } else {
                setMeasureEnd(pt);
              }
              return;
            }
            // Select / drag footprint
            const hit = board.footprints.find((f) => dist(f, pt) <= 3.5);
            if (hit) {
              setSelectedFpId(hit.id);
              onCrossProbeRef?.(hit.ref);
              setRightTab("props");
              if (!hit.locked) {
                dragFpRef.current = { id: hit.id, dx: pt.x - hit.x, dy: pt.y - hit.y };
              }
            } else {
              setSelectedFpId(null);
              panRef.current = { x: e.clientX, y: e.clientY, cx: viewport.cx, cy: viewport.cy };
            }
          }}
          onPointerMove={(e) => {
            const pt = toWorld(e.clientX, e.clientY);
            setCursor(pt);
            if (dragFpRef.current) {
              const { id, dx, dy } = dragFpRef.current;
              onChange(
                {
                  ...board,
                  footprints: board.footprints.map((f) =>
                    f.id === id ? { ...f, x: pt.x - dx, y: pt.y - dy } : f
                  ),
                },
                "Move footprint"
              );
            } else if (panRef.current) {
              const dx = (e.clientX - panRef.current.x) / viewport.zoom;
              const dy = (e.clientY - panRef.current.y) / viewport.zoom;
              setViewport((vp) => ({ ...vp, cx: panRef.current!.cx - dx, cy: panRef.current!.cy - dy }));
            }
          }}
          onPointerUp={() => {
            dragFpRef.current = null;
            panRef.current = null;
          }}
        />
        <div className="pointer-events-none absolute bottom-2 left-3 rounded bg-black/70 px-2 py-0.5 font-mono text-[10px] text-slate-300">
          X {formatCoord(cursor.x, unit)} · Y {formatCoord(cursor.y, unit)} · Unrouted: {ratsnest.length}
          {measured !== null && <span className="ml-2 text-accent">Δ {formatCoord(measured, unit)}</span>}
        </div>
      </div>

      {/* Right Panel: Appearance, Nets, Properties, DRC */}
      <aside className="flex flex-col rounded-2xl border border-border bg-surface p-3 text-xs">
        <div className="mb-2 grid grid-cols-4 gap-1 rounded-lg bg-surface-2 p-0.5 text-[10px] font-medium">
          {(["appearance", "nets", "props", "drc"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setRightTab(tab)}
              data-testid={`pcb-right-tab-${tab}`}
              className={`rounded py-1 capitalize ${rightTab === tab ? "bg-surface text-text shadow-sm" : "text-muted"}`}
            >
              {tab === "drc" ? `DRC(${drcIssues.filter((i) => !i.excluded).length})` : tab}
            </button>
          ))}
        </div>

        {rightTab === "appearance" && (
          <div className="max-h-[430px] space-y-1.5 overflow-y-auto pr-1">
            {(["F.Cu", "B.Cu", "F.SilkS", "B.SilkS", "F.CrtYd", "Edge.Cuts"] as PcbLayerId[]).map((l) => (
              <div key={l} className="flex items-center justify-between rounded-lg border border-border/50 px-2 py-1">
                <button
                  type="button"
                  onClick={() => onActiveLayerChange(l)}
                  className={`flex items-center gap-2 ${activeLayer === l ? "font-semibold text-primary" : ""}`}
                >
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: LAYER_META[l].color }} />
                  {LAYER_META[l].name}
                </button>
                <button
                  type="button"
                  onClick={() => setLayerVis((p) => ({ ...p, [l]: !p[l] }))}
                  aria-label={`Toggle ${l}`}
                >
                  {layerVis[l] ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5 opacity-40" />}
                </button>
              </div>
            ))}
          </div>
        )}

        {rightTab === "nets" && (
          <div className="max-h-[430px] space-y-1 overflow-y-auto">
            {allNets.length === 0 ? (
              <div className="text-[11px] text-muted">No nets yet. Update PCB from Schematic or route tracks.</div>
            ) : (
              allNets.map((net) => (
                <button
                  key={net}
                  type="button"
                  onClick={() => setActiveNet((prev) => (prev === net ? null : net))}
                  className={`flex w-full items-center justify-between rounded border px-2 py-1 font-mono text-[11px] ${
                    activeNet === net ? "border-accent bg-accent/15 text-accent" : "border-border/50"
                  }`}
                >
                  <span>{net}</span>
                  <Cpu className="h-3 w-3 opacity-50" />
                </button>
              ))
            )}
          </div>
        )}

        {rightTab === "props" && (
          <div className="space-y-2">
            {selectedFp ? (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  <label className="text-[10px] text-muted">
                    Ref
                    <input
                      value={selectedFp.ref}
                      onChange={(e) =>
                        onChange(
                          { ...board, footprints: board.footprints.map((f) => (f.id === selectedFp.id ? { ...f, ref: e.target.value } : f)) },
                          "Rename footprint"
                        )
                      }
                      className="mt-0.5 w-full rounded border border-border bg-bg px-2 py-1 font-mono text-xs text-text"
                    />
                  </label>
                  <label className="text-[10px] text-muted">
                    Value
                    <input
                      value={selectedFp.value}
                      onChange={(e) =>
                        onChange(
                          { ...board, footprints: board.footprints.map((f) => (f.id === selectedFp.id ? { ...f, value: e.target.value } : f)) },
                          "Edit footprint value"
                        )
                      }
                      className="mt-0.5 w-full rounded border border-border bg-bg px-2 py-1 font-mono text-xs text-text"
                    />
                  </label>
                </div>
                <div className="text-[10px] text-muted">
                  Footprint: <span className="font-mono text-text">{selectedFp.footprintKey}</span>
                  <br />
                  Source: {selectedFp.source} · Verified: {selectedFp.verified ? "yes" : "no"}
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onChange(
                        { ...board, footprints: board.footprints.map((f) => (f.id === selectedFp.id ? { ...f, rotation: (f.rotation + 90) % 360 } : f)) },
                        "Rotate footprint"
                      )
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border py-1"
                  >
                    <RotateCw className="h-3 w-3" /> R
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange(
                        { ...board, footprints: board.footprints.map((f) => (f.id === selectedFp.id ? { ...f, side: f.side === "F" ? "B" : "F" } : f)) },
                        "Flip footprint"
                      )
                    }
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border py-1"
                  >
                    <FlipHorizontal2 className="h-3 w-3" /> F
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onChange({ ...board, footprints: board.footprints.filter((f) => f.id !== selectedFp.id) }, "Delete footprint");
                      setSelectedFpId(null);
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-danger/40 py-1 text-danger"
                  >
                    <Trash2 className="h-3 w-3" /> Del
                  </button>
                </div>
              </>
            ) : (
              <div className="text-[11px] text-muted">Select a footprint to inspect or transform it.</div>
            )}
          </div>
        )}

        {rightTab === "drc" && (
          <div className="max-h-[430px] space-y-1.5 overflow-y-auto" data-testid="pcb-drc-results">
            {!drcRan ? (
              <div className="text-[11px] text-muted">Click &ldquo;Run DRC&rdquo; to verify rules against your user-entered fab limits.</div>
            ) : drcIssues.length === 0 ? (
              <div className="flex items-center gap-2 rounded-xl border border-success/40 bg-success/10 p-2.5 text-[11px] text-success">
                <CheckCircle2 className="h-4 w-4 shrink-0" /> 0 DRC errors or warnings passed for current rules.
              </div>
            ) : (
              drcIssues.map((it) => (
                <div key={it.id} className="rounded-lg border border-border/60 p-2 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setViewport((vp) => ({ ...vp, cx: it.x, cy: it.y, zoom: Math.max(vp.zoom, 24) }))}
                    className="block w-full text-left"
                  >
                    <span className={it.severity === "error" ? "font-semibold text-danger" : "font-semibold text-warning"}>
                      {it.severity.toUpperCase()}
                    </span>{" "}
                    · {it.rule}
                    <div className="mt-0.5 text-text">{it.message}</div>
                  </button>
                </div>
              ))
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
