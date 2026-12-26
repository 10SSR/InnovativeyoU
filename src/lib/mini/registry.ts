export type MiniToolGroup =
  | "Design"
  | "Electronics"
  | "Code"
  | "Simulate"
  | "Print and Make"
  | "Vision and Control"
  | "Document";

export type MiniMobileSupport = "Works on phone" | "Best on a laptop";
export type MiniToolStatus = "ready" | "beta" | "coming_soon";

export interface MiniToolRegistryEntry {
  key: string;
  name: string;
  group: MiniToolGroup;
  description: string;
  route: string;
  mobileSupport: MiniMobileSupport;
  status: MiniToolStatus;
  iconName:
    | "box"
    | "shield"
    | "calculator"
    | "cpu"
    | "layers"
    | "code"
    | "blocks"
    | "bot"
    | "activity"
    | "move"
    | "printer"
    | "ruler"
    | "camera"
    | "gamepad"
    | "file";
  jsBudgetKb: number;
  honestNote: string;
}

export const MINI_TOOL_GROUPS: MiniToolGroup[] = [
  "Design",
  "Electronics",
  "Code",
  "Simulate",
  "Print and Make",
  "Vision and Control",
  "Document",
];

/**
 * Single source of truth for all Workspace "Mini" Engineering Tools.
 * Only tools that are implemented and usable are marked ready/beta and shown in the launcher.
 */
export const MINI_TOOLS_REGISTRY: MiniToolRegistryEntry[] = [
  // Design
  {
    key: "concept-studio",
    name: "Concept Studio",
    group: "Design",
    description: "Turn a rough project idea into a clear visual layout and parts list before you start building or buying.",
    route: "/workspace/studio",
    mobileSupport: "Best on a laptop",
    status: "ready",
    iconName: "box",
    jsBudgetKb: 220,
    honestNote: "Concept model. Sizes are approximate.",
  },
  {
    key: "strength-check",
    name: "Strength Check",
    group: "Design",
    description: "Quickly check whether a bracket, rod, or beam can safely carry your load before you print or cut it.",
    route: "/workspace/tools/strength-check",
    mobileSupport: "Best on a laptop",
    status: "beta",
    iconName: "shield",
    jsBudgetKb: 65,
    honestNote: "Rough check using standard formulas for simple shapes. It is not a full stress analysis.",
  },
  {
    key: "calculators",
    name: "Calculators",
    group: "Design",
    description: "Size your motors, battery, wires, and resistors in seconds so your project has enough power and runtime.",
    route: "/workspace/tools/calculators",
    mobileSupport: "Works on phone",
    status: "ready",
    iconName: "calculator",
    jsBudgetKb: 55,
    honestNote: "All results are estimates based on typical values. Check your datasheet.",
  },
  // Electronics
  {
    key: "circuit-sim",
    name: "Circuit Simulator",
    group: "Electronics",
    description: "Test your wiring and circuit behavior safely before connecting real parts and risking damage.",
    route: "/workspace/tools/circuit-sim",
    mobileSupport: "Best on a laptop",
    status: "beta",
    iconName: "cpu",
    jsBudgetKb: 180,
    honestNote: "Idealized digital/analog models. Parts without verified data must be checked against datasheets.",
  },
  {
    key: "pcb-viewer",
    name: "PCB Studio",
    group: "Electronics",
    description: "Schematic editor, PCB layout, routing, DRC, 3D view, manufacturing outputs, and real Gerber RS-274X/X2 viewer.",
    route: "/workspace/tools/pcb-viewer",
    mobileSupport: "Best on a laptop",
    status: "beta",
    iconName: "layers",
    jsBudgetKb: 220,
    honestNote: "Rules use user-entered fab limits. Verify all outputs against your fab before ordering.",
  },
  // Code
  {
    key: "blocks",
    name: "Blocks",
    group: "Code",
    description: "Build control logic visually without worrying about syntax errors, ideal for fast prototyping and learning.",
    route: "/workspace/tools/blocks",
    mobileSupport: "Works on phone",
    status: "beta",
    iconName: "blocks",
    jsBudgetKb: 75,
    honestNote: "Starter code generator. Test and adjust pins for your hardware.",
  },
  // Simulate
  {
    key: "robot-arena",
    name: "Robot Arena",
    group: "Simulate",
    description: "Try out obstacle avoidance, line following, and movement strategies before building the real robot.",
    route: "/workspace/tools/robot-arena",
    mobileSupport: "Best on a laptop",
    status: "beta",
    iconName: "bot",
    jsBudgetKb: 120,
    honestNote: "Simplified physics. Good for testing logic, not for predicting real wheel slip.",
  },
  {
    key: "pid-lab",
    name: "PID Lab",
    group: "Simulate",
    description: "Practice getting smooth, steady control and see how adjustments affect stability before testing on hardware.",
    route: "/workspace/tools/pid-lab",
    mobileSupport: "Works on phone",
    status: "ready",
    iconName: "activity",
    jsBudgetKb: 70,
    honestNote: "Ideal model. Real robots need re-tuning.",
  },
  {
    key: "arm-lab",
    name: "Arm Lab",
    group: "Simulate",
    description: "Plan your robot arm's reach and check if your chosen servos are strong enough to lift the payload.",
    route: "/workspace/tools/arm-lab",
    mobileSupport: "Best on a laptop",
    status: "beta",
    iconName: "move",
    jsBudgetKb: 140,
    honestNote: "Ideal rigid links, no flex or backlash.",
  },
  // Print and Make
  {
    key: "print-prep",
    name: "Print Prep",
    group: "Print and Make",
    description: "Check fit, print time, and material needs so your 3D-printed parts come out right the first time.",
    route: "/workspace/tools/print-prep",
    mobileSupport: "Best on a laptop",
    status: "beta",
    iconName: "printer",
    jsBudgetKb: 185,
    honestNote: "Estimates differ from your printer's real time and weight.",
  },
  {
    key: "dxf-export",
    name: "DXF Export",
    group: "Print and Make",
    description: "Create ready-to-cut chassis plates with exact mounting holes and spacing without opening heavy CAD tools.",
    route: "/workspace/tools/dxf-export",
    mobileSupport: "Works on phone",
    status: "ready",
    iconName: "ruler",
    jsBudgetKb: 45,
    honestNote: "Check kerf and hole tolerances on a scrap test cut before production.",
  },
  // Vision and Control
  {
    key: "camera-lab",
    name: "Camera Lab",
    group: "Vision and Control",
    description: "Test target tracking ideas right away and get a clean starting point for your vision-based project.",
    route: "/workspace/tools/camera-lab",
    mobileSupport: "Works on phone",
    status: "beta",
    iconName: "camera",
    jsBudgetKb: 85,
    honestNote: "Runs locally on your device. Nothing is uploaded. Results depend on your camera and lighting.",
  },
  {
    key: "controller",
    name: "Controller & Telemetry",
    group: "Vision and Control",
    description: "Drive, tune, and monitor your robot from one screen with an always-ready emergency stop button.",
    route: "/workspace/tools/controller",
    mobileSupport: "Works on phone",
    status: "beta",
    iconName: "gamepad",
    jsBudgetKb: 80,
    honestNote: "Works in Chrome and Edge; needs a real device to test (loopback mock included).",
  },
  // Document
  {
    key: "report",
    name: "Report & Viva Prep",
    group: "Document",
    description: "Turn your project notes, parts, and results into a neat report and practice answering likely viva questions.",
    route: "/workspace/tools/report",
    mobileSupport: "Works on phone",
    status: "beta",
    iconName: "file",
    jsBudgetKb: 90,
    honestNote: "AI viva answers are drafts based only on your project data. Check with your guide.",
  },
];

export function getRegisteredTool(key: string): MiniToolRegistryEntry | undefined {
  return MINI_TOOLS_REGISTRY.find((t) => t.key === key);
}

export function getToolsByGroup(group: MiniToolGroup): MiniToolRegistryEntry[] {
  return MINI_TOOLS_REGISTRY.filter((t) => t.group === group && t.status !== "coming_soon");
}
