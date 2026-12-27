import type { HistoryAdapter, HistoryToolId } from "./types";
import { conceptStudioAdapter } from "./adapters/concept-studio";
import { askIuAdapter } from "./adapters/ask-iu";
import { pdfGuidesAdapter } from "./adapters/pdf-guides";
import { circuitSimAdapter } from "./adapters/circuit-sim";
import { pcbStudioAdapter } from "./adapters/pcb-studio";
import { printPrepAdapter } from "./adapters/print-prep";
import { blocksAdapter } from "./adapters/blocks";
import { dxfExportAdapter } from "./adapters/dxf-export";
import { reportAdapter } from "./adapters/report";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const HISTORY_ADAPTERS: Record<HistoryToolId, HistoryAdapter<any, any>> = {
  "concept-studio": conceptStudioAdapter,
  "ask-iu": askIuAdapter,
  "pdf-guides": pdfGuidesAdapter,
  "circuit-sim": circuitSimAdapter,
  "pcb-studio": pcbStudioAdapter,
  "print-prep": printPrepAdapter,
  blocks: blocksAdapter,
  "dxf-export": dxfExportAdapter,
  report: reportAdapter,
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function getHistoryAdapter(tool: HistoryToolId): HistoryAdapter<any, any> {
  return HISTORY_ADAPTERS[tool];
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function listHistoryAdapters(): Array<HistoryAdapter<any, any>> {
  return Object.values(HISTORY_ADAPTERS);
}

/**
 * Tools intentionally skipped (no saveable multi-item project concept or simple one-shot calculator).
 */
export const SKIPPED_HISTORY_TOOLS: Array<{ tool: string; route: string; reason: string }> = [
  {
    tool: "Calculators",
    route: "/workspace/tools/calculators",
    reason: "One-shot engineering calculators (motor, battery, wire, resistor); no project state worth reopening.",
  },
  {
    tool: "Strength Check",
    route: "/workspace/tools/strength-check",
    reason: "Single-formula beam/bracket sizing calculator with no multi-item project model.",
  },
  {
    tool: "PID Lab",
    route: "/workspace/tools/pid-lab",
    reason: "Interactive slider tuning sandbox with immediate code output and no saved project concept.",
  },
  {
    tool: "Arm Lab",
    route: "/workspace/tools/arm-lab",
    reason: "Single-screen inverse kinematics and torque calculator without multi-part project state.",
  },
  {
    tool: "Robot Arena",
    route: "/workspace/tools/robot-arena",
    reason: "Live physics sandbox driven by built-in arena presets; runtime pose/trail is ephemeral.",
  },
  {
    tool: "Camera Lab",
    route: "/workspace/tools/camera-lab",
    reason: "Live webcam/device HSV color tracking lab bound to local camera hardware.",
  },
  {
    tool: "Controller & Telemetry",
    route: "/workspace/tools/controller",
    reason: "Live hardware telemetry/emergency-stop console; ephemeral session state.",
  },
  {
    tool: "Compatibility Checker",
    route: "/compatibility",
    reason: "One-shot compatibility lookup across selected components.",
  },
];
