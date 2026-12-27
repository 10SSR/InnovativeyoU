"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { MiniToolFrame } from "./tool-frame";
import { PRINT_FILAMENTS } from "@/lib/mini/materials";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";
import { printPrepAdapter } from "@/lib/history/adapters/print-prep";
import { generateHistoryId } from "@/lib/history/sync";
import type { HistoryItemMeta } from "@/lib/history/types";
import type { Studio3DPanelSnapshot } from "@/components/workspace/studio3d-panel";

const Studio3DPanel = dynamic(
  () => import("@/components/workspace/studio3d-panel").then((m) => m.Studio3DPanel),
  { ssr: false, loading: () => <div className="h-[480px] rounded-2xl border border-border bg-surface animate-pulse" /> }
);

const DEFAULT_SNAPSHOT: Studio3DPanelSnapshot = {
  params: {
    widthMm: 60,
    depthMm: 45,
    heightMm: 22,
    filletMm: 3,
    wallMm: 2.4,
    mode: "solid",
  },
  selectedBoardId: "uno",
  bedId: "ender3",
  layerHeight: 0.2,
  infillPct: 20,
};

export function PrintPrepToolClient() {
  const history = useHistory({ tool: "print-prep" });
  const [historyItemId, setHistoryItemId] = useState<string>("");
  const [title, setTitle] = useState("Enclosure draft");
  const [snapshot, setSnapshot] = useState<Studio3DPanelSnapshot>(DEFAULT_SNAPSHOT);
  const [panelKey, setPanelKey] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hid = new URLSearchParams(window.location.search).get("historyId");
    if (!hid) {
      queueMicrotask(() => setHistoryItemId((cur) => cur || generateHistoryId("pp")));
      return;
    }
    let active = true;
    void history.openItem(hid).then((opened) => {
      if (!active || !opened) {
        if (active) setHistoryItemId((cur) => cur || generateHistoryId("pp"));
        return;
      }
      const m = printPrepAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
      setHistoryItemId(hid);
      setTitle(m.title);
      setSnapshot({
        params: m.params,
        selectedBoardId: m.selectedBoardId,
        bedId: m.bedId,
        layerHeight: m.layerHeight,
        infillPct: m.infillPct,
      });
      setPanelKey((k) => k + 1);
      setTouched(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSnapshotChange = useCallback(
    (next: Studio3DPanelSnapshot) => {
      setSnapshot(next);
      setTouched(true);
    },
    []
  );

  useEffect(() => {
    if (!touched || !historyItemId) return;
    const state = {
      title,
      params: snapshot.params,
      selectedBoardId: snapshot.selectedBoardId,
      bedId: snapshot.bedId,
      layerHeight: snapshot.layerHeight,
      infillPct: snapshot.infillPct,
    };
    history.autosave({
      id: historyItemId,
      title: printPrepAdapter.makeTitle(state),
      summary: printPrepAdapter.makeSummary?.(state) ?? "",
      thumbnail: null,
      schemaVersion: printPrepAdapter.schemaVersion,
      payload: printPrepAdapter.serialize(state),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, snapshot, touched, historyItemId]);

  const handleSelectItem = async (item: HistoryItemMeta) => {
    const opened = await history.openItem(item.id);
    if (!opened) return;
    const m = printPrepAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
    setHistoryItemId(item.id);
    setTitle(m.title);
    setSnapshot({
      params: m.params,
      selectedBoardId: m.selectedBoardId,
      bedId: m.bedId,
      layerHeight: m.layerHeight,
      infillPct: m.infillPct,
    });
    setPanelKey((k) => k + 1);
    setTouched(true);
  };

  const leftPanel = (
    <div className="rounded-2xl border border-border bg-surface p-3 space-y-2 text-xs">
      <div className="px-2 text-[10px] font-semibold uppercase tracking-wide text-muted">
        Typical Filament Defaults
      </div>
      {PRINT_FILAMENTS.map((f) => (
        <div key={f.key} className="rounded-xl border border-border bg-background p-2.5 space-y-0.5">
          <div className="font-semibold">{f.name}</div>
          <div className="text-[11px] font-mono text-muted">
            {f.nozzleTempC}°C / bed {f.bedTempC}°C · {f.densityGCm3} g/cm³
          </div>
          <div className="text-[10px] text-muted">{f.source}</div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="mx-auto flex max-w-[1720px] flex-col gap-3 px-3 py-3 sm:px-5 lg:flex-row lg:items-start">
      <HistoryPanel
        tool="print-prep"
        items={history.items}
        activeId={historyItemId}
        loading={history.loading}
        errorRetrying={history.errorRetrying}
        offlineFallback={history.offlineFallback}
        saveStatus={history.saveStatus}
        isGuest={history.isGuest}
        activeCount={history.activeCount}
        maxItems={history.maxItems}
        limitMessage={history.limitMessage}
        onSelect={(item) => void handleSelectItem(item)}
        onNew={() => {
          setHistoryItemId(generateHistoryId("pp"));
          setTitle("New enclosure");
          setSnapshot(DEFAULT_SNAPSHOT);
          setPanelKey((k) => k + 1);
          setTouched(false);
        }}
        onRename={async (item, next) => {
          const ok = await history.rename(item, next);
          if (item.id === historyItemId) setTitle(next);
          return ok;
        }}
        onTogglePin={history.togglePin}
        onDuplicate={history.duplicate}
        onDelete={history.softDelete}
        onRestore={history.restore}
        onHardDelete={history.hardDelete}
        onRetry={() => void history.refresh()}
        className="lg:sticky lg:top-24 lg:max-h-[calc(100vh-120px)]"
      />
      <div className="min-w-0 flex-1">
        <MiniToolFrame
          toolKey="print-prep"
          title="Print Prep (Mini-Cura)"
          projectName={title}
          saveStatus={history.saveStatus === "saving" ? "saving" : history.saveStatus === "saved" ? "saved" : "local"}
          honestNote="Estimates differ from your printer's real time and weight."
          mobileSupport="Best on a laptop"
          leftPanel={leftPanel}
          howItWorks={[
            "Imports STL, OBJ, and 3MF files or builds parametric enclosures right in the browser.",
            "Uses the built-in planar G-code slicer to estimate layer count, filament grams, and print time.",
          ]}
          whatItCantDo={[
            "Does not generate complex tree supports or variable layer heights.",
            "Always preview exported G-code in your slicer (PrusaSlicer/Cura/Orca) before printing.",
          ]}
        >
          <div className="rounded-2xl border border-border bg-surface p-3 space-y-2">
            <input
              value={title}
              onChange={(e) => { setTouched(true); setTitle(e.target.value); }}
              className="w-full max-w-sm rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-semibold"
              aria-label="Print prep draft title"
            />
            <Studio3DPanel
              key={panelKey}
              projectName={title}
              externalSnapshot={snapshot}
              onSnapshotChange={handleSnapshotChange}
            />
          </div>
        </MiniToolFrame>
      </div>
    </div>
  );
}
