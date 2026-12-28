import { buildCheckedNetlist } from "../studio/electronics";
import { buildCatalogueCarSpec } from "./builders/cars";
import { buildCatalogueDroneSpec, buildCatalogueTrackedSpec } from "./builders/drones-tracked";
import { buildCatalogueArmHandSpec, buildCatalogueLeggedSpec } from "./builders/legged-arms";
import {
  buildCatalogueAircraftSpec,
  buildCatalogueDeviceSpec,
  buildCatalogueMarineSpec,
  buildCatalogueRoverSpec,
} from "./builders/rovers-air-marine-devices";
import { generatePinSyncedCode } from "./code-gen";
import { CATALOGUE_CARS } from "./data/cars";
import { CATALOGUE_DRONES_TRACKED } from "./data/drones-tracked";
import { CATALOGUE_LEGGED_ARMS } from "./data/legged-arms";
import { CATALOGUE_ROVERS_AIR_MARINE_DEVICES } from "./data/rovers-air-marine-devices";
import type { CatalogueBuiltDesign, CatalogueEntry } from "./types";

export * from "./types";
export * from "./code-gen";
export * from "./search";

export const CATALOGUE_200: CatalogueEntry[] = [
  ...CATALOGUE_CARS,
  ...CATALOGUE_DRONES_TRACKED,
  ...CATALOGUE_LEGGED_ARMS,
  ...CATALOGUE_ROVERS_AIR_MARINE_DEVICES,
];

const ENTRY_BY_ID = new Map<string, CatalogueEntry>(CATALOGUE_200.map((e) => [e.id, e]));

export function getCatalogueEntryById(id: string): CatalogueEntry | null {
  return ENTRY_BY_ID.get(id) ?? null;
}

export function buildCatalogueDesign(entry: CatalogueEntry): CatalogueBuiltDesign {
  let spec;
  switch (entry.family) {
    case "car_hyper":
    case "car_mid_engine":
    case "car_muscle":
    case "car_sports":
    case "car_special":
      spec = buildCatalogueCarSpec(entry);
      break;
    case "drone":
      spec = buildCatalogueDroneSpec(entry);
      break;
    case "tracked":
      spec = buildCatalogueTrackedSpec(entry);
      break;
    case "legged":
      spec = buildCatalogueLeggedSpec(entry);
      break;
    case "arm_hand":
      spec = buildCatalogueArmHandSpec(entry);
      break;
    case "rover":
      spec = buildCatalogueRoverSpec(entry);
      break;
    case "aircraft":
      spec = buildCatalogueAircraftSpec(entry);
      break;
    case "marine":
      spec = buildCatalogueMarineSpec(entry);
      break;
    case "device":
      spec = buildCatalogueDeviceSpec(entry);
      break;
  }

  const netlist = buildCheckedNetlist(spec);
  const code = generatePinSyncedCode(entry, netlist);

  return {
    entry,
    spec,
    netlist,
    code,
    codeCompileStatus: "not_compile_checked",
  };
}
