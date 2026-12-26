"use client";

import dynamic from "next/dynamic";
import { MiniToolFrame } from "./tool-frame";
import { PRINT_FILAMENTS } from "@/lib/mini/materials";

const Studio3DPanel = dynamic(
  () => import("@/components/workspace/studio3d-panel").then((m) => m.Studio3DPanel),
  { ssr: false, loading: () => <div className="h-[480px] rounded-2xl border border-border bg-surface animate-pulse" /> }
);

export function PrintPrepToolClient() {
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
    <MiniToolFrame
      toolKey="print-prep"
      title="Print Prep (Mini-Cura)"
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
      <div className="rounded-2xl border border-border bg-surface p-3">
        <Studio3DPanel projectName="mini-print-prep" />
      </div>
    </MiniToolFrame>
  );
}
