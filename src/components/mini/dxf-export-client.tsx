"use client";

import { useEffect, useMemo, useState } from "react";
import { Download } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";
import { dxfExportAdapter } from "@/lib/history/adapters/dxf-export";
import { generateHistoryId } from "@/lib/history/sync";
import type { HistoryItemMeta } from "@/lib/history/types";

export function DxfExportClient() {
  const history = useHistory({ tool: "dxf-export" });
  const [historyItemId, setHistoryItemId] = useState<string>("");
  const [title, setTitle] = useState("Chassis plate");
  const [widthMm, setWidthMm] = useState(160);
  const [heightMm, setHeightMm] = useState(100);
  const [holeDiaMm, setHoleDiaMm] = useState(3.2);
  const [insetMm, setInsetMm] = useState(8);
  const [kerfMm, setKerfMm] = useState(0.15);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hid = new URLSearchParams(window.location.search).get("historyId");
    if (!hid) {
      queueMicrotask(() => setHistoryItemId((cur) => cur || generateHistoryId("dx")));
      return;
    }
    let active = true;
    void history.openItem(hid).then((opened) => {
      if (!active || !opened) {
        if (active) setHistoryItemId((cur) => cur || generateHistoryId("dx"));
        return;
      }
      const m = dxfExportAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
      setHistoryItemId(hid);
      setTitle(m.title);
      setWidthMm(m.widthMm);
      setHeightMm(m.heightMm);
      setHoleDiaMm(m.holeDiaMm);
      setInsetMm(m.insetMm);
      setKerfMm(m.kerfMm);
      setTouched(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!touched || !historyItemId) return;
    const state = { title, widthMm, heightMm, holeDiaMm, insetMm, kerfMm };
    history.autosave({
      id: historyItemId,
      title: dxfExportAdapter.makeTitle(state),
      summary: dxfExportAdapter.makeSummary?.(state) ?? "",
      thumbnail: dxfExportAdapter.makeThumbnail?.(state) ?? null,
      schemaVersion: dxfExportAdapter.schemaVersion,
      payload: dxfExportAdapter.serialize(state),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, widthMm, heightMm, holeDiaMm, insetMm, kerfMm, touched, historyItemId]);

  const effW = widthMm + kerfMm;
  const effH = heightMm + kerfMm;
  const effR = Math.max(0.5, (holeDiaMm - kerfMm) / 2);

  const holes = useMemo(
    () => [
      [insetMm, insetMm],
      [widthMm - insetMm, insetMm],
      [widthMm - insetMm, heightMm - insetMm],
      [insetMm, heightMm - insetMm],
    ],
    [widthMm, heightMm, insetMm]
  );

  const svgMarkup = useMemo(
    () =>
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthMm} ${heightMm}" width="${widthMm}mm" height="${heightMm}mm">
  <rect x="0" y="0" width="${widthMm}" height="${heightMm}" fill="none" stroke="#000" stroke-width="0.2" />
  ${holes.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="${effR.toFixed(2)}" fill="none" stroke="#000" stroke-width="0.2" />`).join("\n  ")}
</svg>`,
    [widthMm, heightMm, holes, effR]
  );

  const buildDxf = () => {
    const lines: string[] = [
      "0", "SECTION", "2", "HEADER",
      "9", "$INSUNITS", "70", "4",
      "0", "ENDSEC",
      "0", "SECTION", "2", "TABLES",
      "0", "TABLE", "2", "LAYER", "70", "1",
      "0", "LAYER", "2", "0", "70", "0", "62", "7", "6", "CONTINUOUS",
      "0", "ENDTAB",
      "0", "ENDSEC",
      "0", "SECTION", "2", "ENTITIES",
      "0", "LINE", "8", "0", "10", "0", "20", "0", "11", String(effW), "21", "0",
      "0", "LINE", "8", "0", "10", String(effW), "20", "0", "11", String(effW), "21", String(effH),
      "0", "LINE", "8", "0", "10", String(effW), "20", String(effH), "11", "0", "21", String(effH),
      "0", "LINE", "8", "0", "10", "0", "20", String(effH), "11", "0", "21", "0",
    ];
    for (const [cx, cy] of holes) {
      lines.push("0", "CIRCLE", "8", "0", "10", String(cx), "20", String(cy), "40", effR.toFixed(3));
    }
    lines.push("0", "ENDSEC", "0", "EOF");
    return lines.join("\n");
  };

  const download = (content: string, ext: "svg" | "dxf", mime: string) => {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `chassis-plate-${widthMm}x${heightMm}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSelectItem = async (item: HistoryItemMeta) => {
    const opened = await history.openItem(item.id);
    if (!opened) return;
    const m = dxfExportAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
    setHistoryItemId(item.id);
    setTitle(m.title);
    setWidthMm(m.widthMm);
    setHeightMm(m.heightMm);
    setHoleDiaMm(m.holeDiaMm);
    setInsetMm(m.insetMm);
    setKerfMm(m.kerfMm);
    setTouched(true);
  };

  return (
    <div className="mx-auto flex max-w-[1720px] flex-col gap-3 px-3 py-3 sm:px-5 lg:flex-row lg:items-start">
      <HistoryPanel
        tool="dxf-export"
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
          setHistoryItemId(generateHistoryId("dx"));
          setTitle("New chassis plate");
          setWidthMm(160);
          setHeightMm(100);
          setHoleDiaMm(3.2);
          setInsetMm(8);
          setKerfMm(0.15);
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
          toolKey="dxf-export"
          title="DXF / SVG Laser Export"
          projectName={title}
          saveStatus={history.saveStatus === "saving" ? "saving" : history.saveStatus === "saved" ? "saved" : "local"}
          honestNote="Check kerf and hole tolerances on a scrap test cut before production."
          mobileSupport="Works on phone"
          toolbarExtras={
            <>
              <button
                type="button"
                data-testid="mini-dxf-export-dxf"
                onClick={() => download(buildDxf(), "dxf", "application/dxf")}
                className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg"
              >
                <Download className="h-3.5 w-3.5" /> DXF
              </button>
              <button
                type="button"
                data-testid="mini-dxf-export-svg"
                onClick={() => download(svgMarkup, "svg", "image/svg+xml")}
                className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted/10"
              >
                <Download className="h-3.5 w-3.5" /> SVG
              </button>
            </>
          }
          rightPanel={
            <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
              <div className="font-semibold">Plate Parameters (mm)</div>
              <label className="block space-y-1">
                <span className="text-muted">Plate name</span>
                <input
                  value={title}
                  onChange={(e) => { setTouched(true); setTitle(e.target.value); }}
                  className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                />
              </label>
              {[
                { label: "Width", val: widthMm, set: setWidthMm },
                { label: "Height", val: heightMm, set: setHeightMm },
                { label: "Hole diameter", val: holeDiaMm, set: setHoleDiaMm },
                { label: "Hole inset", val: insetMm, set: setInsetMm },
                { label: "Laser kerf comp.", val: kerfMm, set: setKerfMm },
              ].map((f) => (
                <label key={f.label} className="block space-y-1">
                  <span className="text-muted">{f.label} (mm)</span>
                  <input
                    type="number"
                    step={0.1}
                    value={f.val}
                    onChange={(e) => { setTouched(true); f.set(Number(e.target.value)); }}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
                  />
                </label>
              ))}
            </div>
          }
          howItWorks={["Generates parametric rectangular plates with 4 corner mounting holes and kerf compensation in mm."]}
          whatItCantDo={["Does not export multi-part nested sheets or complex Bezier contours yet."]}
        >
          <div className="rounded-2xl border border-border bg-surface p-5 flex items-center justify-center">
            <div className="w-full max-w-[540px] rounded-xl border border-border bg-white p-4 [&>svg]:w-full [&>svg]:h-auto" dangerouslySetInnerHTML={{ __html: svgMarkup }} />
          </div>
        </MiniToolFrame>
      </div>
    </div>
  );
}
