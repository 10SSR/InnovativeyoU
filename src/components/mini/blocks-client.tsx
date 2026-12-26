"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { MiniToolFrame } from "./tool-frame";

interface BlockItem {
  id: string;
  kind: "pin_high" | "pin_low" | "delay_ms" | "serial_print" | "servo_write";
  arg: string;
}

const BLOCK_LABELS: Record<BlockItem["kind"], string> = {
  pin_high: "Set Digital Pin HIGH",
  pin_low: "Set Digital Pin LOW",
  delay_ms: "Wait (milliseconds)",
  serial_print: "Serial Print line",
  servo_write: "Set Servo angle (deg)",
};

export function BlocksClient() {
  const [blocks, setBlocks] = useState<BlockItem[]>([
    { id: "b1", kind: "pin_high", arg: "13" },
    { id: "b2", kind: "delay_ms", arg: "500" },
    { id: "b3", kind: "pin_low", arg: "13" },
    { id: "b4", kind: "delay_ms", arg: "500" },
  ]);
  const [lang, setLang] = useState<"arduino" | "micropython">("arduino");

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

  return (
    <MiniToolFrame
      toolKey="blocks"
      title="Blocks"
      honestNote="Starter code generator. Test and adjust pins for your hardware."
      mobileSupport="Works on phone"
      leftPanel={
        <div className="rounded-2xl border border-border bg-surface p-3 space-y-1.5 text-xs">
          <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">Add Block</div>
          {(Object.keys(BLOCK_LABELS) as BlockItem["kind"][]).map((kind) => (
            <button
              key={kind}
              type="button"
              data-testid={`mini-blocks-add-${kind}`}
              onClick={() =>
                setBlocks((prev) => [
                  ...prev,
                  {
                    id: `b-${Date.now()}`,
                    kind,
                    arg: kind === "delay_ms" ? "500" : kind === "serial_print" ? "Hello" : kind === "servo_write" ? "90" : "13",
                  },
                ])
              }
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
              <button type="button" onClick={() => setLang("arduino")} className={`rounded-full px-3 py-1 border ${lang === "arduino" ? "border-primary bg-primary/15" : "border-border text-muted"}`}>Arduino C++</button>
              <button type="button" onClick={() => setLang("micropython")} className={`rounded-full px-3 py-1 border ${lang === "micropython" ? "border-primary bg-primary/15" : "border-border text-muted"}`}>MicroPython</button>
            </div>
          </div>
          <pre data-testid="mini-blocks-code" className="overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px]">{code}</pre>
        </div>
      }
      howItWorks={["Stack sequential hardware blocks to generate readable Arduino C++ or MicroPython starter code."]}
      whatItCantDo={["Lightweight block stacker (not full Blockly runtime) — use Code Studio for complex logic."]}
    >
      <div className="rounded-2xl border border-border bg-surface p-4 space-y-2 text-xs">
        <div className="font-semibold">Program Sequence</div>
        {blocks.length === 0 ? (
          <p className="text-muted py-6 text-center">Add a block from the Tools panel.</p>
        ) : (
          blocks.map((b) => (
            <div key={b.id} className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2">
              <span className="font-medium flex-1">{BLOCK_LABELS[b.kind]}</span>
              <input
                value={b.arg}
                onChange={(e) =>
                  setBlocks((prev) => prev.map((x) => (x.id === b.id ? { ...x, arg: e.target.value } : x)))
                }
                className="w-24 rounded-lg border border-border bg-surface px-2 py-1 font-mono text-[11px]"
              />
              <button type="button" onClick={() => setBlocks((prev) => prev.filter((x) => x.id !== b.id))} className="text-muted hover:text-red-400">
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))
        )}
      </div>
    </MiniToolFrame>
  );
}
