export type LayoutMode = "grid" | "free" | "focus";

export type WidgetShape =
  | "rectangle"
  | "rounded"
  | "chamfered"
  | "pill"
  | "hexagon"
  | "circle"
  | "none";

export type WidgetKind =
  | "project_health"
  | "quick_actions"
  | "upcoming"
  | "assistant"
  | "bench_notes"
  | "next_best_step"
  | "iu_core"
  | "bom_summary"
  | "wiring_preview"
  | "checklist"
  | "timer"
  | "notes_pad"
  | "image_board"
  | "calc_resistor_led"
  | "calc_ohms_law"
  | "calc_voltage_divider"
  | "calc_battery_runtime";

export interface WidgetStyle {
  shape: WidgetShape;
  cornerRadius: number; // px (0..32)
  opacity: number; // 0.2..1
  blur: number; // px (0..24)
  borderColor: string;
  borderWidth: number; // px (0..4)
  glowIntensity: number; // 0..1
  shadow: boolean;
  showHeader: boolean;
  accentColor?: string;
}

export interface WorkspaceWidgetInstance {
  id: string;
  kind: WidgetKind;
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  z: number;
  minimized: boolean;
  maximized: boolean;
  hidden: boolean;
  mobileOrder: number;
  mobileSize: "S" | "M" | "L";
  style?: Partial<WidgetStyle>;
  data?: Record<string, unknown>;
}

export interface WorkspaceBackgroundConfig {
  mode: "preset" | "solid" | "gradient" | "image";
  solidColor: string;
  gradientCss: string;
  imageUrl: string | null;
  imagePath: string | null;
  position: "center" | "top" | "bottom";
  fit: "cover" | "contain";
  zoom: number; // 100..200
  blur: number; // 0..20
  brightness: number; // 20..120
  parallax: boolean;
}

export interface WorkspaceGlobalStyle {
  presetId: string;
  accentColor: string;
  textColor: string;
  panelBgColor: string;
  fontFamily: "rajdhani" | "inter" | "mono";
  fontScale: number; // 0.85..1.25
  density: "compact" | "comfortable" | "spacious";
  defaultWidgetStyle: WidgetStyle;
  background: WorkspaceBackgroundConfig;
  coreAvatarUrl: string | null;
}

export interface WorkspaceLayoutDoc {
  id: string;
  name: string;
  projectId: string | null;
  mode: LayoutMode;
  locked: boolean;
  gridSize: number;
  focusedWidgetId: string | null;
  widgets: WorkspaceWidgetInstance[];
  style: WorkspaceGlobalStyle;
  updatedAt: string;
}
