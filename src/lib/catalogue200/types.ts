import type { DesignSpec } from "../studio/spec-schema";
import type { CheckedNetlist } from "../studio/electronics";

export type CatalogueFamily =
  | "car_hyper"
  | "car_mid_engine"
  | "car_muscle"
  | "car_sports"
  | "car_special"
  | "drone"
  | "tracked"
  | "legged"
  | "arm_hand"
  | "rover"
  | "aircraft"
  | "marine"
  | "device";

export type CatalogueDifficulty = "beginner" | "intermediate" | "advanced";
export type CatalogueStatus = "draft" | "verified";
export type CatalogueController = "arduino_nano" | "arduino_uno" | "esp32_devkit" | "flight_controller_board";

export interface CatalogueEntry {
  id: string;
  index: number;
  displayName: string;
  /** Real product/film names live strictly here as search aliases; never shown as trademarks/logos. */
  searchAliases: string[];
  family: CatalogueFamily;
  categoryLabel: string;
  template: string;
  difficulty: CatalogueDifficulty;
  controller: CatalogueController;
  features: string[];
  sizeMm: [number, number, number];
  colorToken: string;
  accentToken: string;
  /** Unique parametric tuning values differentiating every single entry visually and numerically. */
  params: Record<string, number | string | boolean>;
  teaches: string[];
  assemblySteps: string[];
  safetyNotes: string[];
  /** Always "draft" until physically verified by an admin. */
  status: CatalogueStatus;
  disclaimer: "Original concept. Not affiliated with any brand.";
}

export interface CatalogueBuiltDesign {
  entry: CatalogueEntry;
  spec: DesignSpec;
  netlist: CheckedNetlist;
  code: string;
  codeCompileStatus: "not_compile_checked";
}

export const CATALOGUE_FAMILY_LABELS: Record<CatalogueFamily, string> = {
  car_hyper: "Hypercars",
  car_mid_engine: "Supercars",
  car_muscle: "Muscle Cars",
  car_sports: "Sports & Tuner Cars",
  car_special: "Off-Road & Special",
  drone: "Drones",
  tracked: "Tanks & Tracked",
  legged: "Legged Robots",
  arm_hand: "Arms, Hands & Grippers",
  rover: "Mobile & Autonomous Robots",
  aircraft: "Aircraft & Space",
  marine: "Boats & Underwater",
  device: "Smart Devices & IoT",
};
