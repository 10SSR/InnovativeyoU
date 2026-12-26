"use client";

import dynamic from "next/dynamic";
import { MiniToolFrame } from "./tool-frame";
import { SIM_PARTS_CATALOG } from "@/lib/workspace/sim/parts-library";

const SimulatorPanel = dynamic(
  () => import("@/components/workspace/simulator-panel").then((m) => m.SimulatorPanel),
  { ssr: false, loading: () => <div className="h-[480px] rounded-2xl border border-border bg-surface animate-pulse" /> }
);

export function CircuitSimToolClient() {
  const leftPanel = (
    <div className="rounded-2xl border border-border bg-surface p-3 space-y-2 text-xs">
      <div className="px-2 text-[10px] font-semibold uppercase tracking-wide text-muted">
        Parts Bin ({SIM_PARTS_CATALOG.length})
      </div>
      <div className="max-h-[460px] overflow-y-auto space-y-1">
        {SIM_PARTS_CATALOG.map((p) => (
          <div
            key={p.kind}
            className="rounded-xl border border-border bg-background px-2.5 py-2"
          >
            <div className="font-medium">{p.label}</div>
            <div className="text-[10px] text-muted">
              {p.category} · {p.pins.length} pins · Not verified, check datasheet
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <MiniToolFrame
      toolKey="circuit-sim"
      title="Circuit Simulator (Mini-Tinkercad)"
      honestNote="Idealized digital/analog models. Parts without verified data show 'Not verified, check the datasheet'."
      mobileSupport="Best on a laptop"
      leftPanel={leftPanel}
      howItWorks={[
        "Reuses the Workspace avr8js AVR emulator and built-in analog DC solver.",
        "Pre-compiled example sketches run immediately in-browser at zero server cost.",
      ]}
      whatItCantDo={[
        "Custom cloud C++ compilation is not configured (no paid compile server). Use Arduino IDE or the pre-compiled sketches.",
        "RP2040 / ESP32 emulation and full ngspice WASM are not bundled yet.",
      ]}
    >
      <div className="rounded-2xl border border-border bg-surface p-3">
        <SimulatorPanel bomParts={[]} connections={[]} />
      </div>
    </MiniToolFrame>
  );
}
