"use client";

import dynamic from "next/dynamic";
import { MiniToolFrame } from "./tool-frame";

const CircuitSimulatorCanvas = dynamic(
  () =>
    import("@/components/workspace/sim-canvas/circuit-simulator-canvas").then(
      (m) => m.CircuitSimulatorCanvas
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[580px] rounded-2xl border border-border bg-surface animate-pulse" />
    ),
  }
);

export function CircuitSimToolClient() {
  return (
    <MiniToolFrame
      toolKey="circuit-sim"
      title="Circuit Simulator"
      honestNote="Idealized digital/analog models. Parts without verified data show 'Not verified, check the datasheet'."
      mobileSupport="Best on a laptop"
      howItWorks={[
        "Drag parts from the left bin onto the canvas or breadboard, connect pins with wires, and press Run.",
        "Pins near breadboard holes snap into the column strip netlist automatically.",
      ]}
      whatItCantDo={[
        "Custom cloud C++ compilation is not configured (no paid compile server). Pre-compiled examples run immediately.",
        "Does not simulate component burn-out physics or complex analog SPICE networks.",
      ]}
    >
      <CircuitSimulatorCanvas />
    </MiniToolFrame>
  );
}
