"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, FileText, Sparkles } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";
import { toast } from "@/components/ui/toast";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";
import { reportAdapter } from "@/lib/history/adapters/report";
import { generateHistoryId } from "@/lib/history/sync";
import type { HistoryItemMeta } from "@/lib/history/types";

export function ReportToolClient() {
  const history = useHistory({ tool: "report" });
  const [historyItemId, setHistoryItemId] = useState<string>("");
  const [title, setTitle] = useState("Obstacle-Avoiding Robot Car");
  const [objective, setObjective] = useState("Build a low-cost autonomous robot car using an Arduino Uno and ultrasonic sensor.");
  const [bomText, setBomText] = useState("- Arduino Uno R3 compatible\n- HC-SR04 ultrasonic sensor\n- L298N motor driver\n- 2× N20 gear motors + wheels\n- 18650 cell holder");
  const [calcsText, setCalcsText] = useState("- Battery runtime estimate (2200 mAh @ 600 mA, 80% usable): ~2.93 h");
  const [testsText, setTestsText] = useState("- Enter your measured bench test results here.");
  const [lessonsText, setLessonsText] = useState("- Record wiring fixes and tuning lessons learned.");
  const [viva, setViva] = useState<string | null>(null);
  const [vivaLoading, setVivaLoading] = useState(false);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hid = new URLSearchParams(window.location.search).get("historyId");
    if (!hid) {
      queueMicrotask(() => setHistoryItemId((cur) => cur || generateHistoryId("rp")));
      return;
    }
    let active = true;
    void history.openItem(hid).then((opened) => {
      if (!active || !opened) {
        if (active) setHistoryItemId((cur) => cur || generateHistoryId("rp"));
        return;
      }
      const m = reportAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
      setHistoryItemId(hid);
      setTitle(m.title);
      setObjective(m.objective);
      setBomText(m.bomText);
      setCalcsText(m.calcsText);
      setTestsText(m.testsText);
      setLessonsText(m.lessonsText);
      setViva(m.viva);
      setTouched(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!touched || !historyItemId) return;
    const state = { title, objective, bomText, calcsText, testsText, lessonsText, viva };
    history.autosave({
      id: historyItemId,
      title: reportAdapter.makeTitle(state),
      summary: reportAdapter.makeSummary?.(state) ?? "",
      thumbnail: null,
      schemaVersion: reportAdapter.schemaVersion,
      payload: reportAdapter.serialize(state),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, objective, bomText, calcsText, testsText, lessonsText, viva, touched, historyItemId]);

  const markdown = useMemo(
    () => `# ${title}

## Objective
${objective}

## Bill of Materials (BOM)
${bomText}

## Engineering Calculations (Estimates)
${calcsText}

## Test Results
${testsText}

## Lessons Learned
${lessonsText}
${viva ? `\n## Viva Prep (AI draft, check with your guide)\n${viva}\n` : ""}
`,
    [title, objective, bomText, calcsText, testsText, lessonsText, viva]
  );

  const downloadMarkdown = (filename: string) => {
    const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadPdf = async () => {
    const { jsPDF } = await import("jspdf");
    const doc = new jsPDF({ unit: "mm", format: "a4" });
    doc.setFontSize(14);
    const lines = doc.splitTextToSize(markdown.replace(/^#+\s*/gm, ""), 180);
    doc.text(lines, 15, 20);
    doc.save(`${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-report.pdf`);
  };

  const generateViva = async () => {
    setVivaLoading(true);
    try {
      const res = await fetch("/api/workspace/tools/report/viva", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          summary: `${objective}\n\nBOM:\n${bomText}\n\nCalcs:\n${calcsText}\n\nTests:\n${testsText}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not generate viva questions");
      setViva(data.vivaText);
      setTouched(true);
      toast("Viva draft generated", { type: "success" });
    } catch (err) {
      toast("Viva Prep unavailable", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setVivaLoading(false);
    }
  };

  const handleSelectItem = async (item: HistoryItemMeta) => {
    const opened = await history.openItem(item.id);
    if (!opened) return;
    const m = reportAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
    setHistoryItemId(item.id);
    setTitle(m.title);
    setObjective(m.objective);
    setBomText(m.bomText);
    setCalcsText(m.calcsText);
    setTestsText(m.testsText);
    setLessonsText(m.lessonsText);
    setViva(m.viva);
    setTouched(true);
  };

  return (
    <div className="mx-auto flex max-w-[1720px] flex-col gap-3 px-3 py-3 sm:px-5 lg:flex-row lg:items-start">
      <HistoryPanel
        tool="report"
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
          setHistoryItemId(generateHistoryId("rp"));
          setTitle("New Project Report");
          setObjective("");
          setBomText("");
          setCalcsText("");
          setTestsText("");
          setLessonsText("");
          setViva(null);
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
          toolKey="report"
          title="Report & Viva Prep"
          projectName={title}
          saveStatus={history.saveStatus === "saving" ? "saving" : history.saveStatus === "saved" ? "saved" : "local"}
          honestNote="AI viva answers are drafts based only on your project data. Check with your guide."
          mobileSupport="Works on phone"
          toolbarExtras={
            <>
              <button
                type="button"
                data-testid="mini-report-export-md"
                onClick={() => downloadMarkdown("PROJECT_REPORT.md")}
                className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted/10"
              >
                <Download className="h-3.5 w-3.5" /> Markdown
              </button>
              <button
                type="button"
                data-testid="mini-report-export-readme"
                onClick={() => downloadMarkdown("README.md")}
                className="inline-flex items-center gap-1 rounded-full border border-border px-3 py-1.5 text-xs hover:bg-muted/10"
              >
                <FileText className="h-3.5 w-3.5" /> README
              </button>
              <button
                type="button"
                data-testid="mini-report-export-pdf"
                onClick={downloadPdf}
                className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-medium text-primary-fg"
              >
                <Download className="h-3.5 w-3.5" /> PDF
              </button>
            </>
          }
          rightPanel={
            <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
              <div className="font-semibold">Viva Prep</div>
              <p className="text-muted">Generates 5 draft questions &amp; answers using only the text you entered on the left.</p>
              <button
                type="button"
                data-testid="mini-report-viva-btn"
                disabled={vivaLoading}
                onClick={generateViva}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-full bg-primary py-2 font-medium text-primary-fg disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {vivaLoading ? "Drafting…" : "Generate Viva Questions"}
              </button>
              {viva && (
                <div className="rounded-xl border border-border bg-background p-3 space-y-1 max-h-[340px] overflow-y-auto whitespace-pre-wrap text-[11px]">
                  <div className="text-[10px] font-semibold uppercase text-muted mb-1">
                    AI draft, check with your guide
                  </div>
                  {viva}
                </div>
              )}
            </div>
          }
          howItWorks={[
            "Compiles your editable outline directly into Markdown, README.md, or a printable PDF in the browser.",
            "Optional Viva Prep calls Gemini server-side using only the data you enter.",
          ]}
          whatItCantDo={[
            "Does not invent test results or bibliography citations.",
          ]}
        >
          <div className="space-y-3 rounded-2xl border border-border bg-surface p-4 text-xs">
            <label className="block space-y-1">
              <span className="font-semibold">Project Title</span>
              <input value={title} onChange={(e) => { setTouched(true); setTitle(e.target.value); }} className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm" />
            </label>
            {[
              { label: "Objective", val: objective, set: setObjective, rows: 2 },
              { label: "Bill of Materials (BOM)", val: bomText, set: setBomText, rows: 4 },
              { label: "Calculations Used (Estimates)", val: calcsText, set: setCalcsText, rows: 3 },
              { label: "Measured Test Results", val: testsText, set: setTestsText, rows: 3 },
              { label: "Lessons Learned", val: lessonsText, set: setLessonsText, rows: 2 },
            ].map((f) => (
              <label key={f.label} className="block space-y-1">
                <span className="font-semibold">{f.label}</span>
                <textarea rows={f.rows} value={f.val} onChange={(e) => { setTouched(true); f.set(e.target.value); }} className="w-full rounded-xl border border-border bg-background px-3 py-2 font-mono text-[11px]" />
              </label>
            ))}
          </div>
        </MiniToolFrame>
      </div>
    </div>
  );
}
