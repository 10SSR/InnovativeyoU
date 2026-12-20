import { FEATURES } from "@/lib/flags";
import type {
  WidgetKind,
  WorkspaceGlobalStyle,
  WorkspaceLayoutDoc,
  WorkspaceWidgetInstance,
} from "./types";

export interface ThemePreset {
  id: string;
  name: string;
  accentColor: string;
  textColor: string;
  panelBgColor: string;
  borderColor: string;
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: "gold-hud",
    name: "Gold HUD (Default)",
    accentColor: "#e8b04a",
    textColor: "#f3ece0",
    panelBgColor: "#0e1014",
    borderColor: "rgba(232,176,74,0.45)",
  },
  {
    id: "blueprint-blue",
    name: "Blueprint Blue",
    accentColor: "#38bdf8",
    textColor: "#e0f2fe",
    panelBgColor: "#081426",
    borderColor: "rgba(56,189,248,0.45)",
  },
  {
    id: "terminal-green",
    name: "Terminal Green",
    accentColor: "#4ade80",
    textColor: "#dcfce7",
    panelBgColor: "#07140c",
    borderColor: "rgba(74,222,128,0.45)",
  },
  {
    id: "clean-light",
    name: "Clean Light",
    accentColor: "#b45309",
    textColor: "#111827",
    panelBgColor: "#f8fafc",
    borderColor: "rgba(180,83,9,0.45)",
  },
  {
    id: "high-contrast",
    name: "High Contrast",
    accentColor: "#facc15",
    textColor: "#ffffff",
    panelBgColor: "#000000",
    borderColor: "#facc15",
  },
];

export const ACCENT_PRESETS = [
  { label: "Gold", hex: "#e8b04a" },
  { label: "Cyan", hex: "#38bdf8" },
  { label: "Violet", hex: "#a78bfa" },
  { label: "Green", hex: "#5fd08a" },
  { label: "Red", hex: "#ff6b5e" },
  { label: "White", hex: "#f3ece0" },
];

export interface WidgetCatalogEntry {
  kind: WidgetKind;
  title: string;
  description: string;
  defaultW: number;
  defaultH: number;
  enabled: boolean;
}

export function getAvailableWidgetCatalog(): WidgetCatalogEntry[] {
  const all: WidgetCatalogEntry[] = [
    { kind: "project_health", title: "Project Health", description: "Plan, checks, parts, and tests bars", defaultW: 360, defaultH: 230, enabled: true },
    { kind: "quick_actions", title: "Quick Actions", description: "Module launchers & recent projects", defaultW: 360, defaultH: 210, enabled: true },
    { kind: "upcoming", title: "Upcoming", description: "Due dates & next unfinished steps", defaultW: 360, defaultH: 180, enabled: true },
    { kind: "iu_core", title: "IU Core Ring", description: "Central status ring & custom logo", defaultW: 280, defaultH: 280, enabled: true },
    { kind: "assistant", title: "Assistant", description: "IU Core mini-chat", defaultW: 360, defaultH: 240, enabled: true },
    { kind: "bench_notes", title: "Bench Notes", description: "Latest lessons and project notes", defaultW: 360, defaultH: 180, enabled: true },
    { kind: "next_best_step", title: "Next Best Step", description: "Rule-based next action", defaultW: 360, defaultH: 150, enabled: true },
    { kind: "bom_summary", title: "BOM Summary", description: "Active project parts & total", defaultW: 360, defaultH: 220, enabled: FEATURES.workspaceModules.parts },
    { kind: "wiring_preview", title: "Wiring Preview", description: "Quick link to schematic diagram", defaultW: 360, defaultH: 180, enabled: FEATURES.workspaceModules.wiring },
    { kind: "checklist", title: "Checklist", description: "Interactive scratch checklist", defaultW: 300, defaultH: 220, enabled: true },
    { kind: "timer", title: "Bench Timer", description: "Stopwatch & countdown timer", defaultW: 280, defaultH: 180, enabled: true },
    { kind: "notes_pad", title: "Scratchpad", description: "Quick local bench notes", defaultW: 320, defaultH: 220, enabled: true },
    { kind: "image_board", title: "Image Board", description: "Pin a reference image or schematic", defaultW: 320, defaultH: 240, enabled: true },
    { kind: "calc_resistor_led", title: "LED Resistor Calc", description: "Compute series resistor & power", defaultW: 300, defaultH: 220, enabled: true },
    { kind: "calc_ohms_law", title: "Ohm's Law Calc", description: "V = I × R and P = V × I", defaultW: 300, defaultH: 210, enabled: true },
    { kind: "calc_voltage_divider", title: "Voltage Divider", description: "Compute Vout for R1 / R2", defaultW: 300, defaultH: 220, enabled: true },
    { kind: "calc_battery_runtime", title: "Battery Runtime", description: "Estimate hours from mAh & mA", defaultW: 300, defaultH: 210, enabled: true },
  ];
  return all.filter((w) => w.enabled);
}

export function createDefaultGlobalStyle(): WorkspaceGlobalStyle {
  return {
    presetId: "gold-hud",
    accentColor: "#e8b04a",
    textColor: "#f3ece0",
    panelBgColor: "#0e1014",
    fontFamily: "rajdhani",
    fontScale: 1,
    density: "comfortable",
    defaultWidgetStyle: {
      shape: "chamfered",
      cornerRadius: 12,
      opacity: 0.72,
      blur: 10,
      borderColor: "rgba(232,176,74,0.45)",
      borderWidth: 1,
      glowIntensity: 0.3,
      shadow: true,
      showHeader: true,
    },
    background: {
      mode: "preset",
      solidColor: "#07090c",
      gradientCss: "radial-gradient(circle at 50% 40%, #1c1608 0%, #07090c 70%)",
      imageUrl: null,
      imagePath: null,
      position: "center",
      fit: "cover",
      zoom: 100,
      blur: 0,
      brightness: 100,
      parallax: false,
    },
    coreAvatarUrl: null,
  };
}

export function createDefaultWidgets(): WorkspaceWidgetInstance[] {
  return [
    { id: "w-health", kind: "project_health", title: "Project Health", x: 16, y: 16, w: 380, h: 240, z: 1, minimized: false, maximized: false, hidden: false, mobileOrder: 2, mobileSize: "M" },
    { id: "w-actions", kind: "quick_actions", title: "Quick Actions", x: 16, y: 272, w: 380, h: 200, z: 2, minimized: false, maximized: false, hidden: false, mobileOrder: 3, mobileSize: "M" },
    { id: "w-upcoming", kind: "upcoming", title: "Upcoming", x: 16, y: 488, w: 380, h: 170, z: 3, minimized: false, maximized: false, hidden: false, mobileOrder: 4, mobileSize: "S" },
    { id: "w-core", kind: "iu_core", title: "IU Core", x: 430, y: 140, w: 340, h: 320, z: 4, minimized: false, maximized: false, hidden: false, mobileOrder: 0, mobileSize: "S", style: { shape: "circle", showHeader: false, opacity: 0.25 } },
    { id: "w-assistant", kind: "assistant", title: "Assistant", x: 804, y: 16, w: 400, h: 240, z: 5, minimized: false, maximized: false, hidden: false, mobileOrder: 1, mobileSize: "M" },
    { id: "w-notes", kind: "bench_notes", title: "Bench Notes", x: 804, y: 272, w: 400, h: 180, z: 6, minimized: false, maximized: false, hidden: false, mobileOrder: 6, mobileSize: "S" },
    { id: "w-next", kind: "next_best_step", title: "Next Best Step", x: 804, y: 468, w: 400, h: 160, z: 7, minimized: false, maximized: false, hidden: false, mobileOrder: 5, mobileSize: "S" },
  ];
}

export function createDefaultLayout(projectId: string | null = null): WorkspaceLayoutDoc {
  return {
    id: "default",
    name: "Default Command Deck",
    projectId,
    mode: "grid",
    locked: false,
    gridSize: 16,
    focusedWidgetId: null,
    widgets: createDefaultWidgets(),
    style: createDefaultGlobalStyle(),
    updatedAt: new Date().toISOString(),
  };
}
