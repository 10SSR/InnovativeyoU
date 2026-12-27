"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";
import { HistoryPanel } from "@/components/history/history-panel";
import { useHistory } from "@/hooks/use-history";
import { blocksAdapter, type BlockItemPayload } from "@/lib/history/adapters/blocks";
import { generateHistoryId } from "@/lib/history/sync";
import type { HistoryItemMeta } from "@/lib/history/types";

const BLOCK_LABELS: Record<BlockItemPayload["kind"], string> = {
  pin_high: "Set Digital Pin HIGH",
  pin_low: "Set Digital Pin LOW",
  delay_ms: "Wait (milliseconds)",
  serial_print: "Serial Print line",
  servo_write: "Set Servo angle (deg)",
};

const DEFAULT_BLOCKS: BlockItemPayload[] = [
  { id: "b1", kind: "pin_high", arg: "13" },
  { id: "b2", kind: "delay_ms", arg: "500" },
  { id: "b3", kind: "pin_low", arg: "13" },
  { id: "b4", kind: "delay_ms", arg: "500" },
];

export function BlocksClient() {
  const history = useHistory({ tool: "blocks" });
  const [historyItemId, setHistoryItemId] = useState<string>("");
  const [title, setTitle] = useState("Blink sequence");
  const [blocks, setBlocks] = useState<BlockItemPayload[]>(DEFAULT_BLOCKS);
  const [lang, setLang] = useState<"arduino" | "micropython">("arduino");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const hid = new URLSearchParams(window.location.search).get("historyId");
    if (!hid) {
      queueMicrotask(() => setHistoryItemId((cur) => cur || generateHistoryId("bl")));
      return;
    }
    let active = true;
    void history.openItem(hid).then((opened) => {
      if (!active || !opened) {
        if (active) setHistoryItemId((cur) => cur || generateHistoryId("bl"));
        return;
      }
      const m = blocksAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
      setHistoryItemId(hid);
      setTitle(m.title);
      setBlocks(m.blocks);
      setLang(m.lang);
      setTouched(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!touched || !historyItemId) return;
    const state = { title, blocks, lang };
    history.autosave({
      id: historyItemId,
      title: blocksAdapter.makeTitle(state),
      summary: blocksAdapter.makeSummary?.(state) ?? "",
      thumbnail: null,
      schemaVersion: blocksAdapter.schemaVersion,
      payload: blocksAdapter.serialize(state),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, blocks, lang, touched, historyItemId]);

  const code = useMemo(() => {
    if (lang === "micropython") {
      const body = blocks
        .map((b) => {
          if (b.kind === "pin_high") return `    # Pin ${b.arg} HIGH`;
          if (b.kind === "pin_low") return `    # Pin ${b.arg} LOW`;
          if (b.kind === "delay_ms") return `    time.sleep_ms(${Number(b.arg) || 100})`;
          if (b.kind === "serial_print") return `    print(${JSON.stringify(b.arg)})`;
          return `    # Servo angle ${b.arg}`;
        })
        .join("\n");
      return `import time\n\nwhile True:\n${body || "    pass"}\n`;
    }
    const body = blocks
      .map((b) => {
        if (b.kind === "pin_high") return `  digitalWrite(${Number(b.arg) || 13}, HIGH);`;
        if (b.kind === "pin_low") return `  digitalWrite(${Number(b.arg) || 13}, LOW);`;
        if (b.kind === "delay_ms") return `  delay(${Number(b.arg) || 100});`;
        if (b.kind === "serial_print") return `  Serial.println(${JSON.stringify(b.arg)});`;
        return `  servo.write(${Number(b.arg) || 90});`;
      })
      .join("\n");
    return `void setup() {\n  Serial.begin(9600);\n  pinMode(13, OUTPUT);\n}\n\nvoid loop() {\n${body}\n}\n`;
  }, [blocks, lang]);

  const handleSelectItem = async (item: HistoryItemMeta) => {
    const opened = await history.openItem(item.id);
    if (!opened) return;
    const m = blocksAdapter.migrate(opened.payload.data, opened.payload.schemaVersion);
    setHistoryItemId(item.id);
    setTitle(m.title);
    setBlocks(m.blocks);
    setLang(m.lang);
    setTouched(true);
  };

  return (
    <div className="mx-auto flex max-w-[1720px] flex-col gap-3 px-3 py-3 sm:px-5 lg:flex-row lg:items-start">
      <HistoryPanel
        tool="blocks"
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
          setHistoryItemId(generateHistoryId("bl"));
          setTitle("New Blocks Program");
          setBlocks(DEFAULT_BLOCKS);
          setLang("arduino");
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
          toolKey="blocks"
          title="Blocks"
          projectName={title}
          saveStatus={history.saveStatus === "saving" ? "saving" : history.saveStatus === "saved" ? "saved" : "local"}
          honestNote="Starter code generator. Test and adjust pins for your hardware."
          mobileSupport="Works on phone"
          leftPanel={
            <div className="rounded-2xl border border-border bg-surface p-3 space-y-1.5 text-xs">
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">Add Block</div>
              {(Object.keys(BLOCK_LABELS) as BlockItemPayload["kind"][]).map((kind) => (
                <button
                  key={kind}
                  type="button"
                  data-testid={`mini-blocks-add-${kind}`}
                  onClick={() => {
                    setTouched(true);
                    setBlocks((prev) => [
                      ...prev,
                      {
                        id: `b-${Date.now()}`,
                        kind,
                        arg: kind === "delay_ms" ? "500" : kind === "serial_print" ? "Hello" : kind === "servo_write" ? "90" : "13",
                      },
                    ]);
                  }}
                  className="w-full inline-flex items-center gap-1.5 rounded-xl border border-border bg-background px-3 py-2 text-left hover:border-primary/60"
                >
                  <Plus className="h-3.5 w-3.5" /> {BLOCK_LABELS[kind]}
                </button>
              ))}
            </div>
          }
          bottomPanel={
            <div className="rounded-2xl border border-border bg-surface p-4 space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold">Live Generated Code</span>
                <div className="flex gap-1">
                  <button type="button" onClick={() => { setTouched(true); setLang("arduino"); }} className={`rounded-full px-3 py-1 border ${lang === "arduino" ? "border-primary bg-primary/15" : "border-border text-muted"}`}>Arduino C++</button>
                  <button type="button" onClick={() => { setTouched(true); setLang("micropython"); }} className={`rounded-full px-3 py-1 border ${lang === "micropython" ? "border-primary bg-primary/15" : "border-border text-muted"}`}>MicroPython</button>
                </div>
              </div>
              <pre data-testid="mini-blocks-code" className="overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px]">{code}</pre>
            </div>
          }
          howItWorks={["Stack sequential hardware blocks to generate readable Arduino C++ or MicroPython starter code."]}
          whatItCantDo={["Lightweight block stacker (not full Blockly runtime) — use Code Studio for complex logic."]}
        >
          <div className="rounded-2xl border border-border bg-surface p-4 space-y-2 text-xs">
            <input
              value={title}
              onChange={(e) => { setTouched(true); setTitle(e.target.value); }}
              className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-sm font-semibold"
              aria-label="Blocks program title"
            />
            <div className="font-semibold pt-1">Program Sequence</div>
            {blocks.length === 0 ? (
              <p className="text-muted py-6 text-center">Add a block from the Tools panel.</p>
            ) : (
              blocks.map((b) => (
                <div key={b.id} className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
                  <span className="font-medium flex-1">{BLOCK_LABELS[b.kind]}</span>
                  <input
                    value={b.arg}
                    onChange={(e) => {
                      setTouched(true);
                      setBlocks((prev) => prev.map((x) => (x.id === b.id ? { ...x, arg: e.target.value } : x)));
                    }}
                    className="w-24 rounded-lg border border-border bg-surface px-2 py-1 font-mono text-[11px]"
                  />
                  <button type="button" onClick={() => { setTouched(true); setBlocks((prev) => prev.filter((x) => x.id !== b.id)); }} className="text-muted hover:text-red-400">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </MiniToolFrame>
      </div>
    </div>
  );
}
