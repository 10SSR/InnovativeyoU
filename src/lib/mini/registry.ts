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
    description: "Idea to 2D drawing and interactive 3D concept model.",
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
    description: "Rough strength check for beams, plates, rods, and bolts.",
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
    description: "Torque, battery runtime, wire gauge, drone, gear, and circuit maths.",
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
    description: "Mini-Tinkercad breadboard & AVR logic simulator with pin checks.",
    route: "/workspace/tools/circuit-sim",
    mobileSupport: "Best on a laptop",
    status: "beta",
    iconName: "cpu",
    jsBudgetKb: 180,
    honestNote: "Idealized digital/analog models. Parts without verified data must be checked against datasheets.",
  },
  {
    key: "pcb-viewer",
    name: "PCB Viewer",
    group: "Electronics",
    description: "Inspect Gerber/drill files, toggle layers, measure, and check before ordering.",
    route: "/workspace/tools/pcb-viewer",
    mobileSupport: "Best on a laptop",
    status: "beta",
    iconName: "layers",
    jsBudgetKb: 95,
    honestNote: "View only. This is not a PCB design tool.",
  },
  // Code
  {
    key: "blocks",
    name: "Blocks",
    group: "Code",
    description: "Visual block coding generating Arduino C++ and MicroPython.",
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
    description: "2D differential-drive robot sandbox with sensors, mazes, and JS API.",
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
    description: "Tune Kp, Ki, Kd on 5 plants with live step response metrics and code.",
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
    description: "2–6 link robot arm FK/IK, reach envelope, joint torque, and servo checks.",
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
    description: "Mini-Cura STL/OBJ/3MF viewer, overhang check, planar slicer, and G-code.",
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
    description: "Parametric laser-cut plates, brackets, hubs, and kerf-compensated DXF/SVG.",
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
    description: "On-device HSV colour tracker, line finder, and OpenCV/ESP32-CAM starter code.",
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
    description: "Custom joystick/slider pad over Web Serial, WebSocket, or loopback mock.",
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
    description: "Build a project report (Markdown/PDF), README, and AI-drafted viva questions.",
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
