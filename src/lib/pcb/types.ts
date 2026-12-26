/**
 * Complete versioned PCB Studio project schema (schemaVersion: 1).
 * Shared by Schematic, PCB Layout, Gerber Viewer, and 3D View workspaces.
 */

import type { Vec2 } from "./geometry";
import type { UnitMode } from "./units";

export type PcbLayerId =
  | "F.Cu"
  | "B.Cu"
  | "In1.Cu"
  | "In2.Cu"
  | "F.Mask"
  | "B.Mask"
  | "F.SilkS"
  | "B.SilkS"
  | "F.Paste"
  | "B.Paste"
  | "F.Fab"
  | "B.Fab"
  | "F.CrtYd"
  | "B.CrtYd"
  | "Edge.Cuts";

export const LAYER_META: Record<
  PcbLayerId,
  { name: string; color: string; group: "copper" | "tech" | "outline"; defaultVisible: boolean }
> = {
  "F.Cu": { name: "Top Copper", color: "#ef4444", group: "copper", defaultVisible: true },
  "In1.Cu": { name: "Inner 1 Copper", color: "#eab308", group: "copper", defaultVisible: false },
  "In2.Cu": { name: "Inner 2 Copper", color: "#06b6d4", group: "copper", defaultVisible: false },
  "B.Cu": { name: "Bottom Copper", color: "#3b82f6", group: "copper", defaultVisible: true },
  "F.Mask": { name: "Top Solder Mask", color: "#10b981", group: "tech", defaultVisible: false },
  "B.Mask": { name: "Bottom Solder Mask", color: "#059669", group: "tech", defaultVisible: false },
  "F.SilkS": { name: "Top Silkscreen", color: "#f8fafc", group: "tech", defaultVisible: true },
  "B.SilkS": { name: "Bottom Silkscreen", color: "#94a3b8", group: "tech", defaultVisible: false },
  "F.Paste": { name: "Top Paste", color: "#f97316", group: "tech", defaultVisible: false },
  "B.Paste": { name: "Bottom Paste", color: "#fb923c", group: "tech", defaultVisible: false },
  "F.Fab": { name: "Top Fab", color: "#64748b", group: "tech", defaultVisible: false },
  "B.Fab": { name: "Bottom Fab", color: "#475569", group: "tech", defaultVisible: false },
  "F.CrtYd": { name: "Top Courtyard", color: "#d946ef", group: "tech", defaultVisible: true },
  "B.CrtYd": { name: "Bottom Courtyard", color: "#a21caf", group: "tech", defaultVisible: false },
  "Edge.Cuts": { name: "Board Outline", color: "#facc15", group: "outline", defaultVisible: true },
};

export const MASK_COLORS = {
  green: { label: "Classic Green", hex: "#0f5132", pad: "#eab308" },
  black: { label: "Matte Black", hex: "#141414", pad: "#e2e8f0" },
  white: { label: "Clean White", hex: "#f1f5f9", pad: "#eab308" },
  blue: { label: "Royal Blue", hex: "#1e3a8a", pad: "#eab308" },
  red: { label: "Crimson Red", hex: "#7f1d1d", pad: "#eab308" },
  purple: { label: "OSH Purple", hex: "#4c1d95", pad: "#facc15" },
} as const;

export type MaskColorId = keyof typeof MASK_COLORS;

// ---------- Library metadata ----------
export interface LibraryMeta {
  source: string;
  verified: boolean;
  licence: string;
}

// ---------- Schematic ----------
export type PinElectricalType =
  | "passive"
  | "input"
  | "output"
  | "bidirectional"
  | "power_in"
  | "power_out"
  | "no_connect";

export interface SymbolPinDef {
  number: string;
  name: string;
  x: number; // local mm relative to symbol origin
  y: number;
  electrical: PinElectricalType;
  orientation: "left" | "right" | "up" | "down";
}

export interface SymbolGraphic {
  kind: "line" | "rect" | "circle" | "arc" | "polyline" | "text";
  points?: Vec2[];
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  r?: number;
  text?: string;
  fill?: boolean;
}

export interface SymbolDef extends LibraryMeta {
  key: string;
  name: string;
  category: string;
  refPrefix: string; // R, C, U, J, D, Q, L, SW, PWR, etc.
  defaultValue: string;
  defaultFootprint: string;
  pins: SymbolPinDef[];
  graphics: SymbolGraphic[];
  isPower?: boolean;
}

export interface SchSymbol {
  id: string;
  symbolKey: string;
  ref: string;
  value: string;
  footprint: string;
  x: number;
  y: number;
  rotation: number; // 0, 90, 180, 270
  mirrorX?: boolean;
  datasheet?: string;
  notes?: string;
}

export interface SchWire {
  id: string;
  points: Vec2[];
}

export interface SchLabel {
  id: string;
  name: string;
  x: number;
  y: number;
  rotation?: number;
}

export interface SchPowerPort {
  id: string;
  net: string; // VCC, 3V3, 5V, GND
  x: number;
  y: number;
  rotation?: number;
}

export interface SchNoConnect {
  id: string;
  x: number;
  y: number;
}

export interface SchematicSheet {
  symbols: SchSymbol[];
  wires: SchWire[];
  labels: SchLabel[];
  powerPorts: SchPowerPort[];
  noConnects: SchNoConnect[];
}

export interface ErcIssue {
  id: string;
  severity: "error" | "warning" | "info";
  rule: string;
  message: string;
  x: number;
  y: number;
  objects: string[];
  excluded?: boolean;
  excludeComment?: string;
}

// ---------- PCB ----------
export type PadType = "smd" | "thru_hole" | "np_thru_hole";
export type PadShape = "rect" | "roundrect" | "circle" | "oval";

export interface FootprintPad {
  number: string;
  type: PadType;
  shape: PadShape;
  x: number; // local mm
  y: number;
  w: number;
  h: number;
  drill?: number; // mm for THT/NPTH
  layers: PcbLayerId[];
  roundRectRatio?: number;
}

export interface FootprintDef extends LibraryMeta {
  key: string;
  name: string;
  category: string;
  description: string;
  pads: FootprintPad[];
  courtyard: { minX: number; minY: number; maxX: number; maxY: number };
  silkLines: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  silkCircles?: Array<{ cx: number; cy: number; r: number }>;
  bodyHeightMm: number; // for 3D view
  bodyBox?: { w: number; h: number; shape?: "box" | "cylinder" };
}

export interface PcbPadInstance {
  number: string;
  type: PadType;
  shape: PadShape;
  x: number; // local mm
  y: number;
  w: number;
  h: number;
  drill?: number;
  layers: PcbLayerId[];
  net: string;
}

export interface PcbFootprint {
  id: string;
  footprintKey: string;
  ref: string;
  value: string;
  x: number;
  y: number;
  rotation: number; // degrees
  side: "F" | "B";
  locked?: boolean;
  pads: PcbPadInstance[];
  courtyard: { minX: number; minY: number; maxX: number; maxY: number };
  silkLines: Array<{ x1: number; y1: number; x2: number; y2: number }>;
  silkCircles?: Array<{ cx: number; cy: number; r: number }>;
  bodyHeightMm: number;
  bodyBox?: { w: number; h: number; shape?: "box" | "cylinder" };
  source: string;
  verified: boolean;
  licence: string;
  refOffset?: Vec2;
}

export interface PcbTrack {
  id: string;
  net: string;
  layer: PcbLayerId;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  width: number;
}

export interface PcbVia {
  id: string;
  net: string;
  x: number;
  y: number;
  size: number;
  drill: number;
  layers: [PcbLayerId, PcbLayerId];
}

export interface PcbZone {
  id: string;
  net: string;
  layer: PcbLayerId;
  outline: Vec2[];
  clearance: number;
  minWidth: number;
  thermalRelief: boolean;
  thermalGap: number;
  thermalSpokeWidth: number;
  fillMode: "solid" | "hatched" | "outline";
  priority: number;
  filledPolygons: Vec2[][];
}

export interface PcbOutlineSeg {
  id: string;
  kind: "line" | "arc" | "rect" | "circle";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cx?: number;
  cy?: number;
  r?: number;
}

export interface PcbGraphicText {
  id: string;
  text: string;
  x: number;
  y: number;
  layer: PcbLayerId;
  size: number;
  rotation?: number;
}

export interface NetClass {
  name: string;
  trackWidth: number;
  clearance: number;
  viaSize: number;
  viaDrill: number;
  nets: string[];
}

export interface DesignRules {
  label: string;
  verified: false; // Always false — user must verify against their chosen fab
  minTrackWidth: number;
  minClearance: number;
  minViaSize: number;
  minViaDrill: number;
  minAnnularRing: number;
  minDrillSize: number;
  minHoleToHole: number;
  minEdgeClearance: number;
  minSilkToPad: number;
  netClasses: NetClass[];
}

export interface DrcExclusion {
  issueKey: string;
  comment: string;
  createdAt: string;
}

export interface DrcIssue {
  id: string;
  key: string;
  severity: "error" | "warning" | "info";
  rule: string;
  message: string;
  x: number;
  y: number;
  layer?: PcbLayerId;
  objects: string[];
  excluded?: boolean;
  excludeComment?: string;
}

export interface BoardSetup {
  layerCount: 2 | 4;
  thicknessMm: number;
  maskColor: MaskColorId;
  rules: DesignRules;
}

export interface PcbBoard {
  setup: BoardSetup;
  outline: PcbOutlineSeg[];
  footprints: PcbFootprint[];
  tracks: PcbTrack[];
  vias: PcbVia[];
  zones: PcbZone[];
  texts: PcbGraphicText[];
  drcExclusions: DrcExclusion[];
}

// ---------- Pre-order Checklist ----------
export interface PreOrderCheckItem {
  id: string;
  label: string;
  done: boolean;
  note?: string;
}

// ---------- Full Project ----------
export interface PcbStudioProject {
  schemaVersion: 1;
  id: string;
  name: string;
  description?: string;
  updatedAt: string;
  unit: UnitMode;
  schematic: SchematicSheet;
  pcb: PcbBoard;
  checklist: PreOrderCheckItem[];
  versions?: Array<{ id: string; label: string; savedAt: string; snapshot: string }>;
}

export const TYPICAL_DESIGN_RULES_PRESET: DesignRules = {
  label: "Typical 2-layer values — check your fab",
  verified: false,
  minTrackWidth: 0.15,
  minClearance: 0.15,
  minViaSize: 0.45,
  minViaDrill: 0.2,
  minAnnularRing: 0.125,
  minDrillSize: 0.2,
  minHoleToHole: 0.25,
  minEdgeClearance: 0.3,
  minSilkToPad: 0.15,
  netClasses: [
    { name: "Default", trackWidth: 0.25, clearance: 0.2, viaSize: 0.6, viaDrill: 0.3, nets: [] },
    { name: "Power", trackWidth: 0.5, clearance: 0.2, viaSize: 0.8, viaDrill: 0.4, nets: ["VCC", "5V", "3V3", "GND"] },
  ],
};

export const DEFAULT_PREORDER_CHECKS: PreOrderCheckItem[] = [
  { id: "size", label: "Board dimensions match my enclosure", done: false },
  { id: "holes", label: "Mounting hole positions & diameter checked", done: false },
  { id: "trace", label: "Min trace/space checked against my fab's limits (user-entered)", done: false },
  { id: "drill", label: "Drill sizes verified in Excellon drill table", done: false },
  { id: "silk", label: "Silkscreen labels & polarity marks are readable", done: false },
];

export function createEmptyProject(name = "Untitled Board"): PcbStudioProject {
  return {
    schemaVersion: 1,
    id: "pcb_untitled",
    name,
    updatedAt: "",
    unit: "mm",
    schematic: {
      symbols: [],
      wires: [],
      labels: [],
      powerPorts: [],
      noConnects: [],
    },
    pcb: {
      setup: {
        layerCount: 2,
        thicknessMm: 1.6,
        maskColor: "green",
        rules: structuredClone(TYPICAL_DESIGN_RULES_PRESET),
      },
      outline: [],
      footprints: [],
      tracks: [],
      vias: [],
      zones: [],
      texts: [],
      drcExclusions: [],
    },
    checklist: structuredClone(DEFAULT_PREORDER_CHECKS),
  };
}

export function migratePcbProject(raw: unknown): PcbStudioProject {
  if (!raw || typeof raw !== "object") {
    throw new Error("Invalid PCB project file: expected JSON object.");
  }
  const obj = raw as Partial<PcbStudioProject>;
  if (obj.schemaVersion !== 1 && obj.schemaVersion !== undefined) {
    throw new Error(`Unsupported PCB project schemaVersion: ${String(obj.schemaVersion)}`);
  }
  const base = createEmptyProject(typeof obj.name === "string" ? obj.name : "Imported Board");
  return {
    ...base,
    ...obj,
    schemaVersion: 1,
    schematic: { ...base.schematic, ...(obj.schematic ?? {}) },
    pcb: {
      ...base.pcb,
      ...(obj.pcb ?? {}),
      setup: {
        ...base.pcb.setup,
        ...(obj.pcb?.setup ?? {}),
        rules: {
          ...base.pcb.setup.rules,
          ...(obj.pcb?.setup?.rules ?? {}),
          verified: false,
        },
      },
    },
    checklist: Array.isArray(obj.checklist) ? obj.checklist : base.checklist,
  };
}
