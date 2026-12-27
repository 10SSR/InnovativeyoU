"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FlipHorizontal,
  Maximize2,
  Pause,
  Play,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Search,
  StepForward,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AvrSimRunner } from "@/lib/workspace/sim/avr-runner";
import { simulateRcTransient } from "@/lib/workspace/sim/analog-solver";
import { CIRCUIT_EXAMPLES, DEMO_BLINK_HEX } from "@/lib/workspace/sim/canvas/examples";
import { buildCircuitNetlist, pinKey } from "@/lib/workspace/sim/canvas/netlist";
import {
  CANVAS_PARTS_CATALOG,
  getCatalogPartMeta,
  getPinWorldPosition,
  GRID_PITCH,
} from "@/lib/workspace/sim/canvas/parts-catalog";
import type {
  CanvasPart,
  CanvasPartKind,
  CanvasWire,
  CircuitCanvasState,
  SimCanvasBoardId,
} from "@/lib/workspace/sim/canvas/types";
import { PartDrawing } from "./part-drawing";
import { toast } from "@/components/ui/toast";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";
import { circuitSimAdapter } from "@/lib/history/adapters/circuit-sim";
import { generateHistoryId } from "@/lib/history/sync";
import type { HistoryItemMeta } from "@/lib/history/types";

const STORAGE_KEY = "iyou-circuit-sim-v1";
const WIRE_COLORS = [
  { hex: "#ef4444", label: "Red (5V)" },
  { hex: "#111827", label: "Black (GND)" },
  { hex: "#f97316", label: "Orange" },
  { hex: "#eab308", label: "Yellow" },
  { hex: "#22c55e", label: "Green" },
  { hex: "#3b82f6", label: "Blue" },
  { hex: "#a855f7", label: "Purple" },
];

function makeBlankState(): CircuitCanvasState {
  return {
    name: "Blink an LED",
    board: "uno",
    exampleId: "blink",
    hexCode: DEMO_BLINK_HEX,
    parts: CIRCUIT_EXAMPLES[0]!.state.parts.map((p) => ({ ...p, props: { ...p.props } })),
    wires: CIRCUIT_EXAMPLES[0]!.state.wires.map((w) => ({
      ...w,
      bendPoints: [...w.bendPoints],
    })),
  };
}

export function CircuitSimulatorCanvas() {
  const svgRef = useRef<SVGSVGElement>(null);
  const runnerRef = useRef<AvrSimRunner | null>(null);
  const clipboardRef = useRef<CanvasPart | null>(null);
  const circuitHistory = useHistory({ tool: "circuit-sim" });
  const [historyItemId, setHistoryItemId] = useState<string>("");
  const [historyTouched, setHistoryTouched] = useState(false);

  const [state, setState] = useState<CircuitCanvasState>(() => {
    if (typeof window !== "undefined") {
      try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as CircuitCanvasState;
          if (Array.isArray(parsed.parts) && Array.isArray(parsed.wires)) {
            return parsed;
          }
        }
      } catch {
        // Ignore corrupt storage
      }
    }
    return makeBlankState();
  });
  const [past, setPast] = useState<CircuitCanvasState[]>([]);
  const [future, setFuture] = useState<CircuitCanvasState[]>([]);

  // Selection & viewport
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>([]);
  const [selectedWireId, setSelectedWireId] = useState<string | null>(null);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [partSearch, setPartSearch] = useState("");
  const [pendingPlaceKind, setPendingPlaceKind] = useState<CanvasPartKind | null>(null);
  const [wireColor, setWireColor] = useState("#f97316");
  const [wiringFrom, setWiringFrom] = useState<{ partId: string; pinId: string } | null>(null);
  const [wireBends, setWireBends] = useState<Array<{ x: number; y: number }>>([]);
  const [pointerWorld, setPointerWorld] = useState<{ x: number; y: number } | null>(null);
  const [hoveredNetId, setHoveredNetId] = useState<string | null>(null);
  const [showWireStates, setShowWireStates] = useState(true);
  const [showExamples, setShowExamples] = useState(false);

  // Dragging refs
  const dragModeRef = useRef<
    | { kind: "none" }
    | { kind: "pan"; sx: number; sy: number; px: number; py: number }
    | { kind: "move"; partIds: string[]; sx: number; sy: number; origins: Map<string, { x: number; y: number }> }
  >({ kind: "none" });

  // Simulation state
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [pins, setPins] = useState<Record<string, boolean>>({});
  const [cpuCycles, setCpuCycles] = useState(0);
  const [serialOut, setSerialOut] = useState("");
  const [waveform, setWaveform] = useState<Record<string, boolean[]>>({
    D13: [],
    D9: [],
    D2: [],
  });

  // Bottom drawer
  const [bottomOpen, setBottomOpen] = useState(true);
  const [bottomTab, setBottomTab] = useState<"code" | "serial" | "pins" | "analog">("code");
  const [rcR, setRcR] = useState(1000);
  const [rcCuf, setRcCuf] = useState(10);
  const [rcVs, setRcVs] = useState(5);

  // Autosave to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors
    }
  }, [state]);

  // History helper
  const commitState = useCallback(
    (updater: (prev: CircuitCanvasState) => CircuitCanvasState) => {
      setHistoryTouched(true);
      setState((prev) => {
        const next = updater(prev);
        setPast((p) => [...p.slice(-49), prev]);
        setFuture([]);
        return next;
      });
    },
    []
  );

  const undo = useCallback(() => {
    setPast((p) => {
      if (p.length === 0) return p;
      const previous = p[p.length - 1]!;
      setFuture((f) => [state, ...f]);
      setState(previous);
      return p.slice(0, -1);
    });
  }, [state]);

  const redo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0]!;
      setPast((p) => [...p, state]);
      setState(next);
      return f.slice(1);
    });
  }, [state]);

  // Compute live netlist & design checks
  const netlist = useMemo(
    () => buildCircuitNetlist(state.parts, state.wires),
    [state.parts, state.wires]
  );

  const connectedPins = useMemo(() => {
    const set = new Set<string>();
    for (const net of netlist.nets) {
      if (net.members.length > 1) {
        for (const m of net.members) set.add(pinKey(m.partId, m.pinId));
      }
    }
    return set;
  }, [netlist]);

  // Initialize AVR simulation runner
  const initRunner = useCallback((hex: string) => {
    const r = new AvrSimRunner(hex);
    runnerRef.current = r;
    setPins(r.getPinSnapshot());
    setCpuCycles(0);
    setSerialOut("");
    setWaveform({ D13: [], D9: [], D2: [] });
  }, []);

  useEffect(() => {
    runnerRef.current = new AvrSimRunner(state.hexCode);
  }, [state.hexCode, state.board]);

  // Simulation loop
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const r = runnerRef.current;
      if (!r) return;
      r.stepCycles(Math.round(500 * speed));
      const snap = r.getPinSnapshot();
      setPins(snap);
      setCpuCycles(r.cpu.cycles);
      setSerialOut(r.getSerialOutput());
      setWaveform((prev) => ({
        D13: [...prev.D13.slice(-39), Boolean(snap.D13)],
        D9: [...prev.D9.slice(-39), Boolean(snap.D9)],
        D2: [...prev.D2.slice(-39), Boolean(snap.D2)],
      }));
    }, 60);
    return () => window.clearInterval(id);
  }, [running, speed]);

  // Compute SVG world coordinate from pointer
  const clientToWorld = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 100, y: 100 };
    const rect = svg.getBoundingClientRect();
    return {
      x: Math.round(((clientX - rect.left - pan.x) / zoom) / GRID_PITCH) * GRID_PITCH,
      y: Math.round(((clientY - rect.top - pan.y) / zoom) / GRID_PITCH) * GRID_PITCH,
    };
  };

  // Add part helper
  const placePartAt = (kind: CanvasPartKind, x: number, y: number) => {
    const meta = getCatalogPartMeta(kind);
    const id = `${kind}_${Date.now().toString(36).slice(-4)}`;
    const newPart: CanvasPart = {
      id,
      kind,
      x: Math.max(0, x),
      y: Math.max(0, y),
      rotation: 0,
      flipped: false,
      props: { ...meta.defaultProps },
    };
    commitState((prev) => ({ ...prev, parts: [...prev.parts, newPart] }));
    setSelectedPartIds([id]);
    setSelectedWireId(null);
    setPendingPlaceKind(null);
  };

  // Rotate / Flip / Delete / Duplicate selected
  const rotateSelected = useCallback(() => {
    if (selectedPartIds.length === 0) return;
    commitState((prev) => ({
      ...prev,
      parts: prev.parts.map((p) =>
        selectedPartIds.includes(p.id) ? { ...p, rotation: (p.rotation + 90) % 360 } : p
      ),
    }));
  }, [selectedPartIds, commitState]);

  const flipSelected = useCallback(() => {
    if (selectedPartIds.length === 0) return;
    commitState((prev) => ({
      ...prev,
      parts: prev.parts.map((p) =>
        selectedPartIds.includes(p.id) ? { ...p, flipped: !p.flipped } : p
      ),
    }));
  }, [selectedPartIds, commitState]);

  const deleteSelected = useCallback(() => {
    if (selectedWireId) {
      commitState((prev) => ({ ...prev, wires: prev.wires.filter((w) => w.id !== selectedWireId) }));
      setSelectedWireId(null);
      return;
    }
    if (selectedPartIds.length === 0) return;
    commitState((prev) => ({
      ...prev,
      parts: prev.parts.filter((p) => !selectedPartIds.includes(p.id)),
      wires: prev.wires.filter(
        (w) => !selectedPartIds.includes(w.from.partId) && !selectedPartIds.includes(w.to.partId)
      ),
    }));
    setSelectedPartIds([]);
  }, [selectedPartIds, selectedWireId, commitState]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        deleteSelected();
      } else if (e.key.toLowerCase() === "r") {
        rotateSelected();
      } else if (e.key === "Escape") {
        setWiringFrom(null);
        setWireBends([]);
        setPendingPlaceKind(null);
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "c") {
        const first = state.parts.find((p) => p.id === selectedPartIds[0]);
        if (first) clipboardRef.current = first;
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "v") {
        if (clipboardRef.current) {
          placePartAt(clipboardRef.current.kind, clipboardRef.current.x + 32, clipboardRef.current.y + 32);
        }
      } else if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key) && selectedPartIds.length > 0) {
        e.preventDefault();
        const dx = e.key === "ArrowLeft" ? -GRID_PITCH : e.key === "ArrowRight" ? GRID_PITCH : 0;
        const dy = e.key === "ArrowUp" ? -GRID_PITCH : e.key === "ArrowDown" ? GRID_PITCH : 0;
        commitState((prev) => ({
          ...prev,
          parts: prev.parts.map((p) =>
            selectedPartIds.includes(p.id) ? { ...p, x: p.x + dx, y: p.y + dy } : p
          ),
        }));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPartIds, selectedWireId, state.parts, deleteSelected, rotateSelected, undo, redo]);

  // Pin click to start/finish wire
  const handlePinClick = (partId: string, pinId: string) => {
    if (!wiringFrom) {
      setWiringFrom({ partId, pinId });
      setWireBends([]);
      if (pinId === "5V" || pinId === "VIN" || pinId === "VCC") setWireColor("#ef4444");
      else if (pinId.startsWith("GND") || pinId === "K" || pinId === "NEG") setWireColor("#111827");
      return;
    }
    if (wiringFrom.partId === partId && wiringFrom.pinId === pinId) {
      setWiringFrom(null);
      setWireBends([]);
      return;
    }
    const newWire: CanvasWire = {
      id: `w_${Date.now().toString(36).slice(-4)}`,
      from: wiringFrom,
      to: { partId, pinId },
      color: wireColor,
      bendPoints: wireBends,
    };
    commitState((prev) => ({ ...prev, wires: [...prev.wires, newWire] }));
    setWiringFrom(null);
    setWireBends([]);
  };

  // Interactive controls directly on canvas parts
  const handleInteractiveToggle = (
    partId: string,
    action: "press" | "release" | "switch" | "pot",
    value?: number
  ) => {
    setState((prev) => ({
      ...prev,
      parts: prev.parts.map((p) => {
        if (p.id !== partId) return p;
        if (action === "press") return { ...p, props: { ...p.props, buttonPressed: true } };
        if (action === "release") return { ...p, props: { ...p.props, buttonPressed: false } };
        if (action === "switch") return { ...p, props: { ...p.props, switchOn: !p.props.switchOn } };
        if (action === "pot" && typeof value === "number") {
          return { ...p, props: { ...p.props, potValue: Math.max(0, Math.min(1, value)) } };
        }
        return p;
      }),
    }));
  };

  // Compute live visual states for parts from the netlist + AVR pin states
  const activeButtonPressed = state.parts.some((p) => p.kind === "button" && p.props.buttonPressed);
  const potPart = state.parts.find((p) => p.kind === "potentiometer");
  const potAngleDeg = potPart ? Math.round((potPart.props.potValue ?? 0.5) * 180) : 90;

  const isLedLit = (ledPart: CanvasPart): boolean => {
    if (!running) return false;
    const netA = netlist.pinToNet.get(pinKey(ledPart.id, "A"));
    if (!netA) return false;
    const nInfo = netlist.nets.find((n) => n.id === netA);
    if (!nInfo) return false;
    if (activeButtonPressed) return true;
    return nInfo.mcuPins.some((p) => Boolean(pins[p]));
  };

  const selectedPart = state.parts.find((p) => p.id === selectedPartIds[0]) ?? null;

  const filteredCatalog = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    if (!q) return CANVAS_PARTS_CATALOG;
    return CANVAS_PARTS_CATALOG.filter(
      (p) => p.name.toLowerCase().includes(q) || p.group.toLowerCase().includes(q)
    );
  }, [partSearch]);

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

  // Exports
  const exportJson = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportCsvNetlist = () => {
    const rows = ["Net,Members"];
    for (const n of netlist.nets) {
      rows.push(`"${n.label}","${n.members.map((m) => `${m.partId}:${m.pinId}`).join(" ")}"`);
    }
    const blob = new Blob([rows.join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-netlist.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSvg = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const blob = new Blob([xml], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${state.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const swapBoard = (nextBoard: SimCanvasBoardId) => {
    commitState((prev) => ({
      ...prev,
      board: nextBoard,
      parts: prev.parts.map((p) =>
        p.kind === "uno" || p.kind === "nano" ? { ...p, kind: nextBoard } : p
      ),
    }));
  };

  // Restore ?historyId=... when opened from /history
  useEffect(() => {
    if (typeof window === "undefined") return;
    const hid = new URLSearchParams(window.location.search).get("historyId");
    if (!hid) {
      queueMicrotask(() => setHistoryItemId((cur) => cur || generateHistoryId("ci")));
      return;
    }
    let active = true;
    void circuitHistory.openItem(hid).then((opened) => {
      if (!active || !opened) {
        if (active) setHistoryItemId((cur) => cur || generateHistoryId("ci"));
        return;
      }
      const migrated = circuitSimAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
      setHistoryItemId(hid);
      setState(migrated);
      setPast([]);
      setFuture([]);
      setHistoryTouched(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autosave edits to shared History (2s debounce)
  useEffect(() => {
    if (!historyTouched || !historyItemId) return;
    circuitHistory.autosave({
      id: historyItemId,
      title: circuitSimAdapter.makeTitle(state),
      summary: circuitSimAdapter.makeSummary?.(state) ?? "",
      thumbnail: circuitSimAdapter.makeThumbnail?.(state) ?? null,
      schemaVersion: circuitSimAdapter.schemaVersion,
      payload: circuitSimAdapter.serialize(state),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, historyTouched, historyItemId]);

  const handleSelectHistoryItem = async (item: HistoryItemMeta) => {
    const opened = await circuitHistory.openItem(item.id);
    if (!opened) return;
    const migrated = circuitSimAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
    setRunning(false);
    setHistoryItemId(item.id);
    setState(migrated);
    setPast([]);
    setFuture([]);
    setHistoryTouched(true);
  };

  return (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
      <HistoryPanel
        tool="circuit-sim"
        items={circuitHistory.items}
        activeId={historyItemId}
        loading={circuitHistory.loading}
        errorRetrying={circuitHistory.errorRetrying}
        offlineFallback={circuitHistory.offlineFallback}
        saveStatus={circuitHistory.saveStatus}
        isGuest={circuitHistory.isGuest}
        activeCount={circuitHistory.activeCount}
        maxItems={circuitHistory.maxItems}
        limitMessage={circuitHistory.limitMessage}
        onSelect={(item) => void handleSelectHistoryItem(item)}
        onNew={() => {
          setRunning(false);
          setHistoryItemId(generateHistoryId("ci"));
          setState(makeBlankState());
          setPast([]);
          setFuture([]);
          setHistoryTouched(true);
        }}
        onRename={async (item, nextTitle) => {
          const ok = await circuitHistory.rename(item, nextTitle);
          if (item.id === historyItemId) {
            setState((prev) => ({ ...prev, name: nextTitle }));
          }
          return ok;
        }}
        onTogglePin={circuitHistory.togglePin}
        onDuplicate={circuitHistory.duplicate}
        onDelete={circuitHistory.softDelete}
        onRestore={circuitHistory.restore}
        onHardDelete={circuitHistory.hardDelete}
        onRetry={() => void circuitHistory.refresh()}
        className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-120px)]"
      />
      <div className="min-w-0 flex-1 flex flex-col gap-2 text-xs text-foreground" data-testid="circuit-canvas-app">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={state.name}
            onChange={(e) => {
              setHistoryTouched(true);
              setState((prev) => ({ ...prev, name: e.target.value }));
            }}
            aria-label="Circuit name"
            className="w-40 rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-semibold"
          />
          <select
            value={state.board}
            data-testid="circuit-board-select"
            onChange={(e) => swapBoard(e.target.value as SimCanvasBoardId)}
            className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
          >
            <option value="uno">Arduino Uno</option>
            <option value="nano">Arduino Nano</option>
          </select>

          <div className="relative">
            <button
              type="button"
              data-testid="circuit-examples-btn"
              onClick={() => setShowExamples((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1 hover:bg-muted/10"
            >
              Examples <ChevronDown className="h-3 w-3" />
            </button>
            {showExamples && (
              <div className="absolute left-0 top-9 z-40 w-64 rounded-2xl border border-border bg-surface p-2 shadow-xl space-y-1">
                {CIRCUIT_EXAMPLES.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    data-testid={`circuit-example-${ex.id}`}
                    onClick={() => {
                      setRunning(false);
                      commitState(() => ({
                        ...ex.state,
                        parts: ex.state.parts.map((p) => ({ ...p, props: { ...p.props } })),
                        wires: ex.state.wires.map((w) => ({ ...w, bendPoints: [...w.bendPoints] })),
                      }));
                      setShowExamples(false);
                      toast(`Loaded example: ${ex.name}`, { type: "success" });
                    }}
                    className="w-full rounded-xl p-2 text-left hover:bg-muted/10"
                  >
                    <div className="font-semibold">{ex.name}</div>
                    <div className="text-[10px] text-muted">{ex.description}</div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <button type="button" onClick={undo} disabled={past.length === 0} data-testid="circuit-undo" className="rounded-full border border-border p-1.5 disabled:opacity-40" aria-label="Undo">
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={redo} disabled={future.length === 0} data-testid="circuit-redo" className="rounded-full border border-border p-1.5 disabled:opacity-40" aria-label="Redo">
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={rotateSelected} disabled={selectedPartIds.length === 0} data-testid="circuit-rotate" className="rounded-full border border-border p-1.5 disabled:opacity-40" title="Rotate 90° (R)">
            <RotateCw className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={flipSelected} disabled={selectedPartIds.length === 0} data-testid="circuit-flip" className="rounded-full border border-border p-1.5 disabled:opacity-40" title="Flip">
            <FlipHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => selectedPart && placePartAt(selectedPart.kind, selectedPart.x + 28, selectedPart.y + 28)}
            disabled={!selectedPart}
            data-testid="circuit-duplicate"
            className="rounded-full border border-border p-1.5 disabled:opacity-40"
            title="Duplicate"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={deleteSelected} disabled={selectedPartIds.length === 0 && !selectedWireId} data-testid="circuit-delete" className="rounded-full border border-border p-1.5 text-red-400 disabled:opacity-40" title="Delete">
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="circuit-run-btn"
            onClick={() => setRunning((v) => !v)}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-1.5 font-semibold text-primary-fg"
          >
            {running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {running ? "Pause" : "Run"}
          </button>
          <button
            type="button"
            data-testid="circuit-step-btn"
            onClick={() => {
              const r = runnerRef.current;
              if (!r) return;
              r.stepCycles(100);
              setPins(r.getPinSnapshot());
              setCpuCycles(r.cpu.cycles);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1.5 hover:bg-muted/10"
          >
            <StepForward className="h-3.5 w-3.5" /> Step
          </button>
          <button
            type="button"
            data-testid="circuit-reset-btn"
            onClick={() => {
              setRunning(false);
              initRunner(state.hexCode);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1.5 hover:bg-muted/10"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
          <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded-lg border border-border bg-background px-1.5 py-1">
            <option value={0.5}>0.5×</option>
            <option value={1}>1×</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
          <button type="button" onClick={exportSvg} title="Export SVG" className="rounded-full border border-border p-1.5 hover:bg-muted/10">
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              toast("Circuit autosaved locally", { type: "success" });
            }}
            title="Save"
            className="rounded-full border border-border p-1.5 hover:bg-muted/10"
          >
            <Save className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main 3-Column Workspace: Parts Bin | Canvas | Inspector */}
      <div className="grid gap-2 lg:grid-cols-[210px_minmax(0,1fr)_240px]">
        {/* Parts Bin */}
        <aside className="flex flex-col rounded-2xl border border-border bg-surface p-2.5 max-h-[540px]" data-testid="circuit-parts-bin">
          <div className="relative mb-2">
            <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-muted" />
            <input
              value={partSearch}
              onChange={(e) => setPartSearch(e.target.value)}
              placeholder="Search parts…"
              data-testid="circuit-parts-search"
              className="w-full rounded-xl border border-border bg-background pl-8 pr-2 py-1.5 text-xs"
            />
          </div>
          {pendingPlaceKind && (
            <div className="mb-2 rounded-lg bg-primary/15 px-2 py-1 text-[10px] text-primary">
              Tap/click canvas to place <strong>{getCatalogPartMeta(pendingPlaceKind).name}</strong>
            </div>
          )}
          <div className="flex-1 overflow-y-auto space-y-1 pr-0.5">
            {filteredCatalog.map((meta) => (
              <div
                key={meta.kind}
                draggable
                data-testid={`circuit-bin-${meta.kind}`}
                onDragStart={(e) => {
                  e.dataTransfer.setData("application/iyou-part", meta.kind);
                  e.dataTransfer.effectAllowed = "copy";
                }}
                onClick={() => setPendingPlaceKind(meta.kind)}
                className={`cursor-grab rounded-xl border px-2.5 py-2 transition-colors hover:border-primary ${
                  pendingPlaceKind === meta.kind ? "border-primary bg-primary/10" : "border-border bg-background"
                }`}
              >
                <div className="font-medium leading-tight">{meta.name}</div>
                <div className="text-[10px] text-muted">{meta.group}</div>
              </div>
            ))}
          </div>
        </aside>

        {/* Interactive SVG Canvas */}
        <div className="relative flex flex-col rounded-2xl border border-border bg-[#0b0e14] overflow-hidden min-h-[480px] h-[540px]">
          {/* Wire color + zoom overlay */}
          <div className="absolute left-2.5 top-2.5 z-10 flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface/90 px-2 py-1 backdrop-blur">
            {WIRE_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                title={c.label}
                aria-label={c.label}
                onClick={() => setWireColor(c.hex)}
                className={`h-4 w-4 rounded-full border ${wireColor === c.hex ? "scale-125 border-white" : "border-border"}`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
            <button
              type="button"
              onClick={() => setShowWireStates((v) => !v)}
              className="ml-1 rounded-full border border-border px-2 py-0.5 text-[10px]"
            >
              {showWireStates ? "Live wire" : "Flat wire"}
            </button>
          </div>

          <div className="absolute right-2.5 top-2.5 z-10 flex items-center gap-1 rounded-full border border-border bg-surface/90 px-2 py-1 backdrop-blur">
            <button type="button" onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))} aria-label="Zoom out"><ZoomOut className="h-3.5 w-3.5" /></button>
            <span className="w-9 text-center font-mono text-[10px]">{Math.round(zoom * 100)}%</span>
            <button type="button" onClick={() => setZoom((z) => Math.min(2.5, z + 0.15))} aria-label="Zoom in"><ZoomIn className="h-3.5 w-3.5" /></button>
            <button type="button" onClick={() => { setPan({ x: 0, y: 0 }); setZoom(1); }} aria-label="Reset zoom"><Maximize2 className="h-3.5 w-3.5" /></button>
          </div>

          {wiringFrom && (
            <div className="absolute bottom-2.5 left-1/2 z-10 -translate-x-1/2 rounded-full border border-primary bg-surface px-3 py-1 text-[11px]">
              Drawing wire from <strong>{wiringFrom.partId}:{wiringFrom.pinId}</strong> — click another pin to connect, or Esc to cancel
            </div>
          )}

          <svg
            ref={svgRef}
            data-testid="circuit-canvas-svg"
            className="h-full w-full select-none touch-none"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const kind = e.dataTransfer.getData("application/iyou-part") as CanvasPartKind;
              if (!kind) return;
              const pt = clientToWorld(e.clientX, e.clientY);
              placePartAt(kind, pt.x, pt.y);
            }}
            onPointerDown={(e) => {
              const target = e.target as SVGElement;
              const partEl = target.closest("[data-part-kind]") as SVGElement | null;

              if (pendingPlaceKind && !partEl) {
                const pt = clientToWorld(e.clientX, e.clientY);
                placePartAt(pendingPlaceKind, pt.x, pt.y);
                return;
              }

              if (wiringFrom && !partEl) {
                const pt = clientToWorld(e.clientX, e.clientY);
                setWireBends((prev) => [...prev, pt]);
                return;
              }

              if (partEl) {
                const id = partEl.getAttribute("data-testid")?.replace("circuit-part-", "");
                if (!id) return;
                const nextSelection = e.shiftKey
                  ? selectedPartIds.includes(id)
                    ? selectedPartIds
                    : [...selectedPartIds, id]
                  : [id];
                setSelectedPartIds(nextSelection);
                setSelectedWireId(null);

                const origins = new Map<string, { x: number; y: number }>();
                for (const p of state.parts) {
                  if (nextSelection.includes(p.id)) origins.set(p.id, { x: p.x, y: p.y });
                }
                dragModeRef.current = {
                  kind: "move",
                  partIds: nextSelection,
                  sx: e.clientX,
                  sy: e.clientY,
                  origins,
                };
              } else {
                setSelectedPartIds([]);
                setSelectedWireId(null);
                dragModeRef.current = {
                  kind: "pan",
                  sx: e.clientX,
                  sy: e.clientY,
                  px: pan.x,
                  py: pan.y,
                };
              }
            }}
            onPointerMove={(e) => {
              if (wiringFrom) setPointerWorld(clientToWorld(e.clientX, e.clientY));
              const drag = dragModeRef.current;
              if (drag.kind === "pan") {
                setPan({ x: drag.px + (e.clientX - drag.sx), y: drag.py + (e.clientY - drag.sy) });
              } else if (drag.kind === "move") {
                const dx = Math.round(((e.clientX - drag.sx) / zoom) / 4) * 4;
                const dy = Math.round(((e.clientY - drag.sy) / zoom) / 4) * 4;
                setState((prev) => ({
                  ...prev,
                  parts: prev.parts.map((p) => {
                    const orig = drag.origins.get(p.id);
                    return orig ? { ...p, x: orig.x + dx, y: orig.y + dy } : p;
                  }),
                }));
              }
            }}
            onPointerUp={() => {
              dragModeRef.current = { kind: "none" };
            }}
            onWheel={(e) => {
              e.preventDefault();
              setZoom((z) => Math.max(0.4, Math.min(2.5, Number((z + (e.deltaY < 0 ? 0.1 : -0.1)).toFixed(2)))));
            }}
          >
            <defs>
              <pattern id="circuit-grid" width={GRID_PITCH} height={GRID_PITCH} patternUnits="userSpaceOnUse">
                <circle cx="1" cy="1" r="1" fill="rgba(148,163,184,0.22)" />
              </pattern>
            </defs>
            <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
              <rect x="-1200" y="-1200" width="3600" height="3200" fill="url(#circuit-grid)" />

              {/* Parts */}
              {state.parts.map((part) => (
                <PartDrawing
                  key={part.id}
                  part={part}
                  selected={selectedPartIds.includes(part.id)}
                  running={running}
                  ledOn={part.kind === "led" || part.kind === "rgb_led" ? isLedLit(part) : false}
                  servoAngleDeg={potAngleDeg}
                  motorSpinning={running}
                  buzzerActive={running && Boolean(pins.D8)}
                  pinStates={pins}
                  connectedPins={connectedPins}
                  hoveredNetId={hoveredNetId}
                  pinToNet={netlist.pinToNet}
                  onPinClick={handlePinClick}
                  onInteractiveToggle={handleInteractiveToggle}
                />
              ))}

              {/* Wires */}
              {state.wires.map((w) => {
                const fromPart = state.parts.find((p) => p.id === w.from.partId);
                const toPart = state.parts.find((p) => p.id === w.to.partId);
                if (!fromPart || !toPart) return null;
                const p1 = getPinWorldPosition(fromPart, w.from.pinId);
                const p2 = getPinWorldPosition(toPart, w.to.pinId);
                if (!p1 || !p2) return null;
                const pts = [p1, ...w.bendPoints, p2].map((p) => `${p.x},${p.y}`).join(" ");
                const netId = netlist.pinToNet.get(pinKey(w.from.partId, w.from.pinId));
                const isSelected = selectedWireId === w.id;
                const isHovered = netId != null && hoveredNetId === netId;
                const isHigh =
                  showWireStates &&
                  running &&
                  (pins[w.from.pinId] || pins[w.to.pinId]);
                return (
                  <polyline
                    key={w.id}
                    data-testid={`circuit-wire-${w.id}`}
                    points={pts}
                    fill="none"
                    stroke={isSelected ? "#e8b04a" : isHigh ? "#22c55e" : w.color}
                    strokeWidth={isSelected || isHovered ? 4.5 : 3}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ cursor: "pointer" }}
                    onMouseEnter={() => netId && setHoveredNetId(netId)}
                    onMouseLeave={() => setHoveredNetId(null)}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedWireId(w.id);
                      setSelectedPartIds([]);
                    }}
                  />
                );
              })}

              {/* Active wire preview */}
              {wiringFrom && pointerWorld && (() => {
                const fp = state.parts.find((p) => p.id === wiringFrom.partId);
                const start = fp ? getPinWorldPosition(fp, wiringFrom.pinId) : null;
                if (!start) return null;
                const pts = [start, ...wireBends, pointerWorld].map((p) => `${p.x},${p.y}`).join(" ");
                return <polyline points={pts} fill="none" stroke={wireColor} strokeWidth="2.5" strokeDasharray="5 4" />;
              })()}
            </g>
          </svg>
        </div>

        {/* Right Inspector */}
        <aside className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-3 max-h-[540px] overflow-y-auto" data-testid="circuit-inspector">
          <div>
            <div className="font-semibold mb-1.5">Inspector</div>
            {selectedPart ? (
              <div className="space-y-2 rounded-xl border border-border bg-background p-2.5">
                <div className="font-semibold">{getCatalogPartMeta(selectedPart.kind).name}</div>
                <div className="text-[10px] text-muted">ID: {selectedPart.id} · Not verified, check datasheet</div>

                {selectedPart.kind === "resistor" && (
                  <label className="block space-y-1">
                    <span className="text-muted">Resistance (Ω)</span>
                    <input
                      type="number"
                      value={selectedPart.props.resistorOhms ?? 220}
                      onChange={(e) =>
                        commitState((prev) => ({
                          ...prev,
                          parts: prev.parts.map((p) =>
                            p.id === selectedPart.id
                              ? { ...p, props: { ...p.props, resistorOhms: Number(e.target.value) } }
                              : p
                          ),
                        }))
                      }
                      className="w-full rounded border border-border bg-surface px-2 py-1 font-mono"
                    />
                  </label>
                )}

                {selectedPart.kind === "led" && (
                  <label className="block space-y-1">
                    <span className="text-muted">LED colour</span>
                    <select
                      value={selectedPart.props.ledColor ?? "red"}
                      onChange={(e) =>
                        commitState((prev) => ({
                          ...prev,
                          parts: prev.parts.map((p) =>
                            p.id === selectedPart.id
                              ? { ...p, props: { ...p.props, ledColor: e.target.value as "red" } }
                              : p
                          ),
                        }))
                      }
                      className="w-full rounded border border-border bg-surface px-2 py-1"
                    >
                      <option value="red">Red</option>
                      <option value="green">Green</option>
                      <option value="blue">Blue</option>
                      <option value="yellow">Yellow</option>
                      <option value="white">White</option>
                    </select>
                  </label>
                )}

                {selectedPart.kind === "potentiometer" && (
                  <label className="block space-y-1">
                    <span className="text-muted">Knob ({Math.round((selectedPart.props.potValue ?? 0.5) * 100)}%)</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={selectedPart.props.potValue ?? 0.5}
                      onChange={(e) => handleInteractiveToggle(selectedPart.id, "pot", Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                )}

                {selectedPart.kind === "breadboard" && (
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={Boolean(selectedPart.props.splitRails)}
                      onChange={(e) =>
                        commitState((prev) => ({
                          ...prev,
                          parts: prev.parts.map((p) =>
                            p.id === selectedPart.id
                              ? { ...p, props: { ...p.props, splitRails: e.target.checked } }
                              : p
                          ),
                        }))
                      }
                    />
                    <span>Split power rails at centre</span>
                  </label>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-muted">Click a part on the canvas to inspect or edit it.</p>
            )}
          </div>

          {/* Design Checks */}
          <div className="border-t border-border pt-2 space-y-1.5" data-testid="circuit-design-checks">
            <div className="font-semibold">Design Checks</div>
            {netlist.checks.map((c) => (
              <div
                key={c.id}
                className={`rounded-lg border p-2 text-[10px] ${
                  c.severity === "fail"
                    ? "border-red-500/40 bg-red-500/10 text-red-300"
                    : c.severity === "warn"
                      ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                      : "border-green-500/30 bg-green-500/10 text-green-300"
                }`}
              >
                <div className="font-semibold">{c.title}</div>
                <div className="opacity-85">{c.detail}</div>
              </div>
            ))}
          </div>

          {/* Nets List */}
          <div className="border-t border-border pt-2 space-y-1" data-testid="circuit-nets-list">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Nets ({netlist.nets.length})</span>
              <button type="button" onClick={exportCsvNetlist} className="text-[10px] text-primary hover:underline">
                CSV
              </button>
            </div>
            <div className="space-y-1 max-h-36 overflow-y-auto font-mono text-[10px]">
              {netlist.nets.slice(0, 20).map((n) => (
                <div
                  key={n.id}
                  onMouseEnter={() => setHoveredNetId(n.id)}
                  onMouseLeave={() => setHoveredNetId(null)}
                  className="rounded border border-border bg-background px-2 py-1 truncate"
                >
                  {n.label} · {n.members.length} pins
                </div>
              ))}
            </div>
          </div>

          <button type="button" onClick={exportJson} className="mt-auto rounded-full border border-border py-1.5 text-[11px] hover:bg-muted/10">
            Export JSON
          </button>
        </aside>
      </div>

      {/* Bottom Collapsible Tabs */}
      <div className="rounded-2xl border border-border bg-surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-border px-3 py-1.5">
          <div className="flex gap-1.5">
            {(
              [
                { key: "code", label: "Code" },
                { key: "serial", label: "Serial monitor" },
                { key: "pins", label: "Pins & logic analyser" },
                { key: "analog", label: "Analog probe (RC)" },
              ] as const
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                data-testid={`circuit-tab-${t.key}`}
                onClick={() => {
                  setBottomTab(t.key);
                  setBottomOpen(true);
                }}
                className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                  bottomTab === t.key ? "bg-primary/15 text-foreground" : "text-muted hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setBottomOpen((v) => !v)}
            className="rounded-full p-1 hover:bg-muted/10"
            aria-label="Toggle bottom panel"
          >
            {bottomOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
        </div>

        {bottomOpen && (
          <div className="p-3">
            {bottomTab === "code" && (
              <div className="space-y-2">
                <div className="text-[11px] text-muted">
                  Intel HEX program running on avr8js (custom cloud C++ compile not available yet — examples run immediately).
                </div>
                <textarea
                  rows={4}
                  value={state.hexCode}
                  onChange={(e) => setState((prev) => ({ ...prev, hexCode: e.target.value }))}
                  className="w-full rounded-xl border border-border bg-background p-2.5 font-mono text-[11px]"
                />
              </div>
            )}

            {bottomTab === "serial" && (
              <pre className="h-28 overflow-y-auto rounded-xl border border-border bg-background p-2.5 font-mono text-[11px]">
                {serialOut || "Serial output appears here when the sketch writes to USART."}
              </pre>
            )}

            {bottomTab === "pins" && (
              <div className="space-y-2">
                <div className="font-mono text-[10px] text-muted">Cycles: {cpuCycles}</div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {(["D13", "D9", "D2"] as const).map((pin) => (
                    <div key={pin} className="rounded-xl border border-border bg-background p-2">
                      <div className="mb-1 flex justify-between font-mono text-[10px]">
                        <span>{pin}</span>
                        <span>{pins[pin] ? "HIGH" : "LOW"}</span>
                      </div>
                      <div className="flex h-6 items-end gap-0.5">
                        {waveform[pin].map((v, i) => (
                          <div
                            key={i}
                            className="flex-1 rounded-t"
                            style={{
                              height: v ? "100%" : "18%",
                              backgroundColor: v ? "#22c55e" : "#334155",
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {bottomTab === "analog" && (
              <div className="grid gap-3 sm:grid-cols-[220px_minmax(0,1fr)] items-center">
                <div className="space-y-1.5 text-[11px]">
                  <label className="flex justify-between items-center gap-2">
                    <span className="text-muted">R (Ω)</span>
                    <input type="number" value={rcR} onChange={(e) => setRcR(Number(e.target.value))} className="w-24 rounded border border-border bg-background px-2 py-1 font-mono" />
                  </label>
                  <label className="flex justify-between items-center gap-2">
                    <span className="text-muted">C (µF)</span>
                    <input type="number" value={rcCuf} onChange={(e) => setRcCuf(Number(e.target.value))} className="w-24 rounded border border-border bg-background px-2 py-1 font-mono" />
                  </label>
                  <label className="flex justify-between items-center gap-2">
                    <span className="text-muted">Vs (V)</span>
                    <input type="number" value={rcVs} onChange={(e) => setRcVs(Number(e.target.value))} className="w-24 rounded border border-border bg-background px-2 py-1 font-mono" />
                  </label>
                  <div className="font-mono text-[10px] text-muted">τ = {(rcResult.theoreticalTauSec * 1000).toFixed(1)} ms</div>
                </div>
                <svg viewBox="0 0 360 90" className="w-full h-24 rounded-xl border border-border bg-background">
                  <polyline
                    fill="none"
                    stroke="#e8b04a"
                    strokeWidth="2"
                    points={rcResult.samples
                      .map((s, i) => `${(i / Math.max(1, rcResult.samples.length - 1)) * 350 + 5},${82 - (s.vCap / Math.max(0.1, rcVs)) * 72}`)
                      .join(" ")}
                  />
                </svg>
              </div>
            )}
          </div>
        )}
      </div>
      </div>
    </div>
  );
}
