"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Box,
  Cpu,
  Download,
  FileCode2,
  FolderOpen,
  HelpCircle,
  Keyboard,
  Layers,
  Redo2,
  Save,
  Settings2,
  Undo2,
  X,
} from "lucide-react";
import { CommandStack } from "@/lib/pcb/commands";
import { runDrc } from "@/lib/pcb/drc";
import { parseManufacturingFile, type ParsedGerberLayer } from "@/lib/pcb/gerber-parser";
import {
  buildFabricationZip,
  exportBoardBomCsv,
  exportBoardSvg,
  exportExcellonDrill,
  exportGerberLayer,
  exportPickAndPlaceCsv,
  layerFilename,
} from "@/lib/pcb/gerber-writer";
import { importKicadPcb, type KicadImportReport } from "@/lib/pcb/kicad-import";
import { updatePcbFromSchematic } from "@/lib/pcb/netlist";
import {
  createEmptyProject,
  migratePcbProject,
  type PcbLayerId,
  type PcbStudioProject,
} from "@/lib/pcb/types";
import {
  PCB_GRID_PRESETS_MM,
  TRACK_WIDTH_PRESETS_MM,
  type UnitMode,
  VIA_PRESETS_MM,
} from "@/lib/pcb/units";
import { GerberViewerPanel } from "./gerber-viewer-panel";
import { PcbCanvasPanel } from "./pcb-canvas-panel";
import { SchematicPanel } from "./schematic-panel";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";
import { pcbStudioAdapter } from "@/lib/history/adapters/pcb-studio";
import { generateHistoryId } from "@/lib/history/sync";
import type { HistoryItemMeta } from "@/lib/history/types";

const Pcb3DView = dynamic(() => import("./pcb-3d-view").then((m) => m.Pcb3DView), {
  ssr: false,
  loading: () => (
    <div className="flex h-[520px] items-center justify-center rounded-2xl border border-border bg-surface text-xs text-muted">
      Loading 3D viewer…
    </div>
  ),
});

type WorkspaceTab = "schematic" | "pcb" | "gerber" | "3d";

const STORAGE_KEY = "innovativeyou.pcbStudio.v1";

const SHORTCUTS = [
  { key: "X", action: "Route track" },
  { key: "V", action: "Place via / switch layer while routing" },
  { key: "/", action: "Toggle F.Cu / B.Cu active layer" },
  { key: "R", action: "Rotate selected symbol / footprint" },
  { key: "F", action: "Flip selected footprint (Top/Bottom)" },
  { key: "B", action: "Refill all copper zones" },
  { key: "A", action: "Place schematic symbol" },
  { key: "W", action: "Draw schematic wire" },
  { key: "L", action: "Place net label" },
  { key: "Del", action: "Delete selected item" },
  { key: "Ctrl+Z / Ctrl+Y", action: "Undo / Redo (unlimited in-session)" },
  { key: "Esc", action: "Cancel active tool" },
];

export function PcbStudioClient() {
  const stackRef = useRef<CommandStack<PcbStudioProject> | null>(null);
  const pcbHistory = useHistory({ tool: "pcb-studio" });
  const [historyItemId, setHistoryItemId] = useState<string>("");
  const [project, setProject] = useState<PcbStudioProject>(() => createEmptyProject("Untitled Board"));
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("gerber");
  const [unit, setUnit] = useState<UnitMode>("mm");
  const [gridMm, setGridMm] = useState<number>(1.27);
  const [trackWidth, setTrackWidth] = useState<number>(0.25);
  const [viaPresetIdx, setViaPresetIdx] = useState<number>(1);
  const [activeLayer, setActiveLayer] = useState<PcbLayerId>("F.Cu");
  const [drcErrorCount, setDrcErrorCount] = useState<number>(0);
  const [crossRef, setCrossRef] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>("Ready");
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [kicadReport, setKicadReport] = useState<KicadImportReport | null>(null);
  const [externalGerbers, setExternalGerbers] = useState<ParsedGerberLayer[] | null>(null);

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(Boolean(stackRef.current?.canUndo));
    setCanRedo(Boolean(stackRef.current?.canRedo));
  }, []);

  // Restore saved project from localStorage
  useEffect(() => {
    const t = window.setTimeout(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const loaded = migratePcbProject(JSON.parse(raw));
          stackRef.current = new CommandStack(loaded);
          setProject(loaded);
          setUnit(loaded.unit || "mm");
        } else {
          stackRef.current = new CommandStack(createEmptyProject("Untitled Board"));
        }
      } catch {
        stackRef.current = new CommandStack(createEmptyProject("Untitled Board"));
      } finally {
        syncHistoryFlags();
        setHydrated(true);
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [syncHistoryFlags]);

  // Autosave to localStorage & shared History (2s debounced)
  useEffect(() => {
    if (!hydrated || !historyItemId) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...project, unit, updatedAt: new Date().toISOString() }));
    } catch {
      // ignore quota
    }
    const histState = { project, activeTab, unit, gridMm };
    pcbHistory.autosave({
      id: historyItemId,
      title: pcbStudioAdapter.makeTitle(histState),
      summary: pcbStudioAdapter.makeSummary?.(histState) ?? "",
      thumbnail: pcbStudioAdapter.makeThumbnail?.(histState) ?? null,
      schemaVersion: pcbStudioAdapter.schemaVersion,
      payload: pcbStudioAdapter.serialize(histState),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, unit, activeTab, gridMm, hydrated, historyItemId]);

  // Restore ?historyId=... when opened from /history
  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    const hid = new URLSearchParams(window.location.search).get("historyId");
    if (!hid) {
      queueMicrotask(() => setHistoryItemId((cur) => cur || generateHistoryId("pcb")));
      return;
    }
    let active = true;
    void pcbHistory.openItem(hid).then((opened) => {
      if (!active || !opened) {
        if (active) setHistoryItemId((cur) => cur || generateHistoryId("pcb"));
        return;
      }
      const migrated = pcbStudioAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
      setHistoryItemId(hid);
      stackRef.current = new CommandStack(migrated.project);
      setProject(migrated.project);
      setActiveTab(migrated.activeTab);
      setUnit(migrated.unit);
      setGridMm(migrated.gridMm);
      syncHistoryFlags();
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated]);

  const handleSelectHistoryItem = async (item: HistoryItemMeta) => {
    const opened = await pcbHistory.openItem(item.id);
    if (!opened) return;
    const migrated = pcbStudioAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
    setHistoryItemId(item.id);
    stackRef.current = new CommandStack(migrated.project);
    setProject(migrated.project);
    setActiveTab(migrated.activeTab);
    setUnit(migrated.unit);
    setGridMm(migrated.gridMm);
    syncHistoryFlags();
  };

  const commit = useCallback((next: PcbStudioProject, label: string) => {
    if (!stackRef.current) stackRef.current = new CommandStack(project);
    const saved = stackRef.current.commit(next, label);
    setProject(saved);
    syncHistoryFlags();
    setStatusMsg(label);
  }, [project, syncHistoryFlags]);

  const handleUndo = useCallback(() => {
    const prev = stackRef.current?.undo();
    if (prev) {
      setProject(prev);
      syncHistoryFlags();
      setStatusMsg("Undid last action");
    }
  }, [syncHistoryFlags]);

  const handleRedo = useCallback(() => {
    const next = stackRef.current?.redo();
    if (next) {
      setProject(next);
      syncHistoryFlags();
      setStatusMsg("Redid action");
    }
  }, [syncHistoryFlags]);

  // Global Undo/Redo shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "y" || (e.shiftKey && e.key.toLowerCase() === "z"))) {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleUndo, handleRedo]);

  const handleUpdatePcbFromSchematic = () => {
    const res = updatePcbFromSchematic(project.schematic, project.pcb);
    commit({ ...project, pcb: res.board }, `Update PCB (+${res.added.length} / ~${res.updated.length})`);
    setActiveTab("pcb");
    setStatusMsg(
      res.warnings.length
        ? `Updated PCB with warnings: ${res.warnings.join("; ")}`
        : `PCB synced: ${res.added.length} added, ${res.updated.length} updated`
    );
  };

  const handleSaveJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name.replace(/[^a-zA-Z0-9_-]+/g, "_")}.pcb-studio.json`;
    a.click();
    setStatusMsg("Exported project JSON");
  };

  const handleOpenProjectOrKicad = async (file: File | null) => {
    if (!file) return;
    const text = await file.text();
    if (file.name.toLowerCase().endsWith(".kicad_pcb")) {
      const { board, report } = importKicadPcb(text, project.pcb);
      commit({ ...project, pcb: board }, `Imported ${file.name}`);
      setKicadReport(report);
      setActiveTab("pcb");
      return;
    }
    try {
      const parsed = migratePcbProject(JSON.parse(text));
      commit(parsed, `Opened ${file.name}`);
    } catch (err) {
      setStatusMsg(`Open failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleExportZip = async () => {
    const blob = await buildFabricationZip(project);
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${project.name.replace(/[^a-zA-Z0-9_-]+/g, "_")}-fab-gerbers.zip`;
    a.click();
    setStatusMsg("Exported fabrication ZIP");
  };

  const handleOpenExportInGerberViewer = () => {
    const layers: PcbLayerId[] = ["F.Cu", "B.Cu", "F.Mask", "F.SilkS", "Edge.Cuts"];
    const parsed: ParsedGerberLayer[] = layers.map((l) =>
      parseManufacturingFile(exportGerberLayer(project.pcb, l, project.name), layerFilename(project.name, l))
    );
    parsed.push(parseManufacturingFile(exportExcellonDrill(project.pcb, "PTH"), `${project.name}-PTH.drl`));
    setExternalGerbers(parsed);
    setShowExportModal(false);
    setActiveTab("gerber");
    setStatusMsg("Opened exported Gerbers in viewer (round-trip check)");
  };

  const preflight = useMemo(() => {
    const issues = runDrc(project.pcb).filter((i) => !i.excluded);
    const errs = issues.filter((i) => i.severity === "error").length;
    const hasOutline = project.pcb.outline.length > 0;
    const hasDrills =
      project.pcb.vias.length > 0 ||
      project.pcb.footprints.some((f) => f.pads.some((p) => p.drill && p.drill > 0));
    return { errs, hasOutline, hasDrills };
  }, [project.pcb]);

  const viaPreset = VIA_PRESETS_MM[viaPresetIdx] ?? VIA_PRESETS_MM[1]!;

  return (
    <div className="mx-auto flex min-h-[calc(100vh-80px)] max-w-[1760px] flex-col gap-3 px-3 py-3 sm:px-5 lg:flex-row lg:items-start" data-testid="pcb-studio-root">
      <HistoryPanel
        tool="pcb-studio"
        items={pcbHistory.items}
        activeId={historyItemId}
        loading={pcbHistory.loading}
        errorRetrying={pcbHistory.errorRetrying}
        offlineFallback={pcbHistory.offlineFallback}
        saveStatus={pcbHistory.saveStatus}
        isGuest={pcbHistory.isGuest}
        activeCount={pcbHistory.activeCount}
        maxItems={pcbHistory.maxItems}
        limitMessage={pcbHistory.limitMessage}
        onSelect={(item) => void handleSelectHistoryItem(item)}
        onNew={() => {
          const fresh = createEmptyProject("Untitled Board");
          setHistoryItemId(generateHistoryId("pcb"));
          stackRef.current = new CommandStack(fresh);
          setProject(fresh);
          syncHistoryFlags();
        }}
        onRename={pcbHistory.rename}
        onTogglePin={pcbHistory.togglePin}
        onDuplicate={pcbHistory.duplicate}
        onDelete={pcbHistory.softDelete}
        onRestore={pcbHistory.restore}
        onHardDelete={pcbHistory.hardDelete}
        onRetry={() => void pcbHistory.refresh()}
        className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-120px)]"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5">
      {/* Header / Menu Bar */}
      <header className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/workspace/tools"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-border hover:bg-surface-2"
            aria-label="Back to Engineering Tools"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-heading text-base font-bold leading-tight">PCB Studio</h1>
              <input
                value={project.name}
                onChange={(e) => setProject({ ...project, name: e.target.value })}
                className="w-40 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-medium hover:border-border focus:border-primary focus:outline-none"
                aria-label="Project name"
                data-testid="pcb-project-name"
              />
            </div>
            <p className="text-[10px] text-muted">
              Schematic, PCB layout, DRC, manufacturing outputs &amp; real Gerber viewer. Rules use user-entered limits.
            </p>
          </div>
        </div>

        {/* Workspace Tabs */}
        <nav className="flex flex-wrap items-center gap-1 rounded-full border border-border bg-surface-2 p-0.5 text-xs" role="tablist">
          {[
            { id: "schematic" as const, label: "Schematic", icon: FileCode2 },
            { id: "pcb" as const, label: "PCB", icon: Cpu },
            { id: "gerber" as const, label: "Gerber Viewer", icon: Layers },
            { id: "3d" as const, label: "3D View", icon: Box },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              data-testid={`pcb-tab-${tab.id}`}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-medium transition-colors ${
                activeTab === tab.id ? "bg-primary text-primary-fg" : "text-muted hover:text-text"
              }`}
            >
              <tab.icon className="h-3.5 w-3.5" /> {tab.label}
            </button>
          ))}
        </nav>

        <div className="flex flex-wrap items-center gap-1.5">
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-surface-2" title="Open JSON or .kicad_pcb">
            <FolderOpen className="h-3.5 w-3.5" /> Open
            <input
              type="file"
              accept=".json,.kicad_pcb"
              className="hidden"
              onChange={(e) => handleOpenProjectOrKicad(e.target.files?.[0] ?? null)}
              data-testid="pcb-open-project-input"
            />
          </label>
          <button type="button" onClick={handleSaveJson} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-surface-2" data-testid="pcb-save-json">
            <Save className="h-3.5 w-3.5" /> Save
          </button>
          <button type="button" onClick={() => setShowRulesModal(true)} className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 hover:bg-surface-2" data-testid="pcb-rules-btn">
            <Settings2 className="h-3.5 w-3.5" /> Rules
          </button>
          <button type="button" onClick={() => setShowShortcuts(true)} className="inline-flex items-center gap-1 rounded-full border border-border p-1.5 hover:bg-surface-2" aria-label="Keyboard shortcuts" data-testid="pcb-shortcuts-btn">
            <Keyboard className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-1.5 text-[11px]">
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleUndo} disabled={!canUndo} className="rounded border border-border p-1 disabled:opacity-35" aria-label="Undo" data-testid="pcb-undo">
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button type="button" onClick={handleRedo} disabled={!canRedo} className="rounded border border-border p-1 disabled:opacity-35" aria-label="Redo" data-testid="pcb-redo">
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <span className="h-4 w-px bg-border" />
          <label className="inline-flex items-center gap-1 text-muted">
            Grid
            <select value={gridMm} onChange={(e) => setGridMm(Number(e.target.value))} className="rounded border border-border bg-bg px-1.5 py-0.5 text-text">
              {PCB_GRID_PRESETS_MM.map((g) => (
                <option key={g} value={g}>{g} mm</option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-1 text-muted">
            Track
            <select value={trackWidth} onChange={(e) => setTrackWidth(Number(e.target.value))} className="rounded border border-border bg-bg px-1.5 py-0.5 text-text">
              {TRACK_WIDTH_PRESETS_MM.map((w) => (
                <option key={w} value={w}>{w} mm</option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-1 text-muted">
            Via
            <select value={viaPresetIdx} onChange={(e) => setViaPresetIdx(Number(e.target.value))} className="rounded border border-border bg-bg px-1.5 py-0.5 text-text">
              {VIA_PRESETS_MM.map((v, i) => (
                <option key={v.label} value={i}>{v.label}</option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-1 text-muted">
            Layer
            <select value={activeLayer} onChange={(e) => setActiveLayer(e.target.value as PcbLayerId)} className="rounded border border-border bg-bg px-1.5 py-0.5 text-text">
              <option value="F.Cu">F.Cu (Top)</option>
              <option value="B.Cu">B.Cu (Bottom)</option>
            </select>
          </label>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setUnit((u) => (u === "mm" ? "mil" : "mm"))}
            data-testid="pcb-unit-toggle"
            className="rounded-full border border-border px-2.5 py-0.5 font-mono font-medium hover:bg-surface-2"
          >
            Units: {unit}
          </button>
          <span className="hidden text-[10px] text-muted md:inline">Best on a laptop</span>
        </div>
      </div>

      {/* Phone viewer-only notice */}
      <div className="rounded-xl border border-border bg-surface px-3 py-2 text-[11px] text-muted md:hidden">
        Best on a laptop — showing viewer-friendly layout for Gerber &amp; board inspection on phones.
      </div>

      {/* Active Workspace */}
      <main className="flex-1">
        {activeTab === "schematic" && (
          <SchematicPanel
            sheet={project.schematic}
            unit={unit}
            highlightedRef={crossRef}
            onCrossProbeRef={setCrossRef}
            onChange={(nextSheet, label) => commit({ ...project, schematic: nextSheet }, label)}
            onUpdatePcb={handleUpdatePcbFromSchematic}
          />
        )}
        {activeTab === "pcb" && (
          <PcbCanvasPanel
            board={project.pcb}
            unit={unit}
            activeLayer={activeLayer}
            gridMm={gridMm}
            trackWidth={trackWidth}
            viaSize={viaPreset.size}
            viaDrill={viaPreset.drill}
            highlightedRef={crossRef}
            onCrossProbeRef={setCrossRef}
            onActiveLayerChange={setActiveLayer}
            onDrcCountChange={setDrcErrorCount}
            onOpenExportModal={() => setShowExportModal(true)}
            onChange={(nextBoard, label) => commit({ ...project, pcb: nextBoard }, label)}
          />
        )}
        {activeTab === "gerber" && (
          <GerberViewerPanel
            unit={unit}
            maskColor={project.pcb.setup.maskColor}
            onMaskColorChange={(color) =>
              commit({ ...project, pcb: { ...project.pcb, setup: { ...project.pcb.setup, maskColor: color } } }, "Change mask color")
            }
            checklist={project.checklist}
            onChecklistChange={(next) => setProject({ ...project, checklist: next })}
            externalLayers={externalGerbers}
            onExternalLayersConsumed={() => setExternalGerbers(null)}
          />
        )}
        {activeTab === "3d" && <Pcb3DView board={project.pcb} />}
      </main>

      {/* Status Bar */}
      <footer className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-1.5 font-mono text-[10px] text-muted">
        <span>{statusMsg}</span>
        <span>
          Layer: {activeLayer} · Grid: {gridMm} mm · Footprints: {project.pcb.footprints.length} · Tracks: {project.pcb.tracks.length} · DRC Errors: {drcErrorCount}
        </span>
      </footer>

      {/* Board Setup / Rules Modal */}
      {showRulesModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="Board Setup and Design Rules">
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-surface p-5 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-bold">Board Setup &amp; Fab Rules</h2>
              <button type="button" onClick={() => setShowRulesModal(false)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <p className="rounded-lg border border-warning/40 bg-warning/10 p-2 text-[11px] text-warning">
              Typical values — check your fab. These limits are user-entered and marked <code>verified: false</code>.
            </p>
            <div className="grid grid-cols-2 gap-2">
              {([
                ["minTrackWidth", "Min Track Width (mm)"],
                ["minClearance", "Min Clearance (mm)"],
                ["minViaSize", "Min Via Size (mm)"],
                ["minViaDrill", "Min Via Drill (mm)"],
                ["minAnnularRing", "Min Annular Ring (mm)"],
                ["minEdgeClearance", "Edge Clearance (mm)"],
              ] as const).map(([key, label]) => (
                <label key={key} className="space-y-0.5 text-[10px] text-muted">
                  <span>{label}</span>
                  <input
                    type="number"
                    step="0.05"
                    value={project.pcb.setup.rules[key]}
                    onChange={(e) =>
                      commit(
                        {
                          ...project,
                          pcb: {
                            ...project.pcb,
                            setup: {
                              ...project.pcb.setup,
                              rules: { ...project.pcb.setup.rules, [key]: Number(e.target.value), verified: false },
                            },
                          },
                        },
                        `Update rule ${key}`
                      )
                    }
                    className="w-full rounded border border-border bg-bg px-2 py-1 font-mono text-xs text-text"
                  />
                </label>
              ))}
            </div>
            <button type="button" onClick={() => setShowRulesModal(false)} className="w-full rounded-full bg-primary py-2 font-medium text-primary-fg">
              Done
            </button>
          </div>
        </div>
      )}

      {/* Export Manufacturing Package Modal */}
      {showExportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="Export Manufacturing Package">
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-surface p-5 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-bold">Manufacturing Outputs &amp; Pre-flight</h2>
              <button type="button" onClick={() => setShowExportModal(false)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <ul className="space-y-1.5 rounded-xl border border-border bg-surface-2 p-3 text-[11px]">
              <li>Board outline present: <strong>{preflight.hasOutline ? "Pass" : "Missing"}</strong></li>
              <li>DRC errors (user-entered rules): <strong>{preflight.errs}</strong></li>
              <li>Drill hits present: <strong>{preflight.hasDrills ? "Yes" : "None (check if expected)"}</strong></li>
            </ul>
            <p className="text-[10px] text-muted">
              Check the items above and verify output files in the Gerber Viewer against your fab&apos;s published limits.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={handleExportZip} className="inline-flex items-center justify-center gap-1 rounded-full bg-primary py-2 font-medium text-primary-fg" data-testid="pcb-download-fab-zip">
                <Download className="h-3.5 w-3.5" /> Download ZIP
              </button>
              <button type="button" onClick={handleOpenExportInGerberViewer} className="inline-flex items-center justify-center gap-1 rounded-full border border-border py-2 font-medium hover:bg-surface-2" data-testid="pcb-roundtrip-gerber">
                <Layers className="h-3.5 w-3.5" /> Verify in Viewer
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([exportBoardBomCsv(project.pcb)], { type: "text/csv" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `${project.name}-bom.csv`;
                  a.click();
                }}
                className="rounded-full border border-border py-1.5 hover:bg-surface-2"
              >
                BOM CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([exportPickAndPlaceCsv(project.pcb)], { type: "text/csv" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `${project.name}-pos.csv`;
                  a.click();
                }}
                className="rounded-full border border-border py-1.5 hover:bg-surface-2"
              >
                Pick-and-Place CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  const blob = new Blob([exportBoardSvg(project.pcb)], { type: "image/svg+xml" });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = `${project.name}.svg`;
                  a.click();
                }}
                className="col-span-2 rounded-full border border-border py-1.5 hover:bg-surface-2"
              >
                Export SVG Plot
              </button>
            </div>
            <Link href="/custom/new?type=custom-pcb" className="block text-center text-[11px] font-medium text-accent hover:underline">
              Attach package to a Custom PCB request →
            </Link>
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Dialog */}
      {showShortcuts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="Keyboard Shortcuts">
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-surface p-5 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-bold flex items-center gap-1.5"><HelpCircle className="h-4 w-4" /> Keyboard Shortcuts</h2>
              <button type="button" onClick={() => setShowShortcuts(false)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-1.5">
              {SHORTCUTS.map((s) => (
                <div key={s.key} className="flex justify-between border-b border-border/50 py-1">
                  <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px]">{s.key}</kbd>
                  <span className="text-muted">{s.action}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* KiCad Import Report Modal */}
      {kicadReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-label="KiCad Import Report">
          <div className="w-full max-w-md space-y-3 rounded-2xl border border-border bg-surface p-5 text-xs shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-heading text-sm font-bold">KiCad Import Report</h2>
              <button type="button" onClick={() => setKicadReport(null)} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <ul className="space-y-1 text-[11px]">
              <li>Footprints imported: <strong>{kicadReport.footprintsImported}</strong></li>
              <li>Tracks imported: <strong>{kicadReport.tracksImported}</strong></li>
              <li>Vias imported: <strong>{kicadReport.viasImported}</strong></li>
              <li>Outline items imported: <strong>{kicadReport.outlineImported}</strong></li>
            </ul>
            {kicadReport.notImported.length > 0 && (
              <div className="rounded-lg border border-warning/40 bg-warning/10 p-2 text-[11px] text-warning">
                <div className="font-semibold">Not imported:</div>
                <ul className="list-disc pl-4">
                  {kicadReport.notImported.map((n, i) => <li key={i}>{n}</li>)}
                </ul>
              </div>
            )}
            <button type="button" onClick={() => setKicadReport(null)} className="w-full rounded-full bg-primary py-2 font-medium text-primary-fg">
              OK
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
