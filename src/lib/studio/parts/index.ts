import { getCatalogMappingForKey } from "./catalog-map";
import { DRONE_AND_ROBOT_PARTS } from "./drone-and-robot-pack";
import { getSilhouetteForKey } from "./silhouettes";
import type { StudioPartDefinition } from "./types";

function definePart(
  partial: Omit<StudioPartDefinition, "skuKey" | "slugHint" | "silhouettes">
): StudioPartDefinition {
  const mapping = getCatalogMappingForKey(partial.key);
  return {
    ...partial,
    skuKey: mapping?.skuKey ?? null,
    slugHint: mapping?.slugHint ?? null,
    silhouettes: getSilhouetteForKey(partial.key),
  };
}

/**
 * The 14 core electronics parts + 6 generic/structural parts + 5 generic primitives.
 * Dimensions are approximate [widthX, heightY, depthZ] in millimetres.
 */
export const STUDIO_PARTS_LIBRARY: StudioPartDefinition[] = [
  // 14 core parts
  definePart({
    key: "arduino_uno",
    name: "Arduino Uno-style board",
    category: "controller",
    defaultSizeMm: [69, 14, 53],
    isGeneric: false,
    labelAnchor: [0, 1.2, 0],
  }),
  definePart({
    key: "arduino_nano",
    name: "Arduino Nano-style board",
    category: "controller",
    defaultSizeMm: [45, 10, 18],
    isGeneric: false,
    labelAnchor: [0, 1.3, 0],
  }),
  definePart({
    key: "esp32_devkit",
    name: "ESP32 dev board",
    category: "controller",
    defaultSizeMm: [52, 12, 28],
    isGeneric: false,
    labelAnchor: [0, 1.25, 0],
  }),
  definePart({
    key: "raspberry_pi_pico",
    name: "Raspberry Pi Pico",
    category: "controller",
    defaultSizeMm: [51, 5, 21],
    isGeneric: false,
    labelAnchor: [0, 1.4, 0],
  }),
  definePart({
    key: "hc_sr04",
    name: "HC-SR04 ultrasonic sensor",
    category: "sensor",
    defaultSizeMm: [45, 20, 15],
    isGeneric: false,
    labelAnchor: [0, 1.2, 0],
  }),
  definePart({
    key: "ir_obstacle",
    name: "IR obstacle sensor",
    category: "sensor",
    defaultSizeMm: [32, 8, 14],
    isGeneric: false,
    labelAnchor: [0, 1.3, 0],
  }),
  definePart({
    key: "mpu6050",
    name: "MPU6050 IMU module",
    category: "sensor",
    defaultSizeMm: [21, 5, 16],
    isGeneric: false,
    labelAnchor: [0, 1.4, 0],
  }),
  definePart({
    key: "l298n",
    name: "L298N motor driver",
    category: "driver",
    defaultSizeMm: [43, 27, 43],
    isGeneric: false,
    labelAnchor: [0, 1.2, 0],
  }),
  definePart({
    key: "sg90_servo",
    name: "SG90 micro servo",
    category: "actuator",
    defaultSizeMm: [32, 28, 12],
    isGeneric: false,
    labelAnchor: [0, 1.25, 0],
    animationHint: "oscillate_y",
  }),
  definePart({
    key: "n20_motor",
    name: "N20 gear motor",
    category: "actuator",
    defaultSizeMm: [34, 12, 12],
    isGeneric: false,
    labelAnchor: [0, 1.3, 0],
    animationHint: "rotate_x",
  }),
  definePart({
    key: "wheel",
    name: "Robot wheel",
    category: "actuator",
    defaultSizeMm: [26, 64, 64],
    isGeneric: false,
    labelAnchor: [0, 1.15, 0],
    animationHint: "rotate_x",
  }),
  definePart({
    key: "cell_18650",
    name: "18650 Li-ion cell",
    category: "power",
    defaultSizeMm: [65, 18, 18],
    isGeneric: false,
    labelAnchor: [0, 1.3, 0],
  }),
  definePart({
    key: "holder_18650",
    name: "18650 cell holder",
    category: "power",
    defaultSizeMm: [76, 21, 22],
    isGeneric: false,
    labelAnchor: [0, 1.2, 0],
  }),
  definePart({
    key: "breadboard",
    name: "MB102 breadboard (830 pt)",
    category: "prototype",
    defaultSizeMm: [165, 9, 55],
    isGeneric: false,
    labelAnchor: [0, 1.35, 0],
  }),
  // Generic hardware & structural parts
  definePart({
    key: "chassis_plate",
    name: "Chassis plate",
    category: "structure",
    defaultSizeMm: [200, 4, 120],
    isGeneric: true,
    labelAnchor: [0, 1.8, 0],
  }),
  definePart({
    key: "standoff",
    name: "Brass standoff",
    category: "fastener",
    defaultSizeMm: [6, 15, 6],
    isGeneric: true,
    labelAnchor: [0, 1.3, 0],
  }),
  definePart({
    key: "screw",
    name: "M3 screw",
    category: "fastener",
    defaultSizeMm: [6, 10, 6],
    isGeneric: true,
    labelAnchor: [0, 1.4, 0],
  }),
  definePart({
    key: "wire",
    name: "Jumper wire",
    category: "wiring",
    defaultSizeMm: [60, 2, 2],
    isGeneric: true,
    labelAnchor: [0, 2.0, 0],
  }),
  definePart({
    key: "battery_box",
    name: "Battery box",
    category: "power",
    defaultSizeMm: [78, 22, 42],
    isGeneric: true,
    labelAnchor: [0, 1.25, 0],
  }),
  definePart({
    key: "switch",
    name: "Power toggle switch",
    category: "power",
    defaultSizeMm: [20, 16, 12],
    isGeneric: true,
    labelAnchor: [0, 1.35, 0],
  }),
  // Generic primitives
  definePart({
    key: "box",
    name: "Generic box",
    category: "primitive",
    defaultSizeMm: [40, 20, 30],
    isGeneric: true,
    labelAnchor: [0, 1.2, 0],
  }),
  definePart({
    key: "cylinder",
    name: "Generic cylinder",
    category: "primitive",
    defaultSizeMm: [20, 30, 20],
    isGeneric: true,
    labelAnchor: [0, 1.2, 0],
  }),
  definePart({
    key: "sphere",
    name: "Generic sphere",
    category: "primitive",
    defaultSizeMm: [24, 24, 24],
    isGeneric: true,
    labelAnchor: [0, 1.2, 0],
  }),
  definePart({
    key: "plate",
    name: "Generic plate",
    category: "primitive",
    defaultSizeMm: [100, 4, 60],
    isGeneric: true,
    labelAnchor: [0, 1.8, 0],
  }),
  definePart({
    key: "tube",
    name: "Generic tube",
    category: "primitive",
    defaultSizeMm: [12, 40, 12],
    isGeneric: true,
    labelAnchor: [0, 1.2, 0],
  }),
  definePart({
    key: "wing_plate",
    name: "Wing plate",
    category: "structure",
    defaultSizeMm: [140, 4, 36],
    isGeneric: true,
    labelAnchor: [0, 1.8, 0],
  }),
  definePart({
    key: "axle",
    name: "Axle rod",
    category: "structure",
    defaultSizeMm: [120, 6, 6],
    isGeneric: true,
    labelAnchor: [0, 1.5, 0],
    animationHint: "rotate_x",
  }),
  definePart({
    key: "shell_body",
    name: "Body shell (extruded profile)",
    category: "structure",
    defaultSizeMm: [240, 42, 96],
    isGeneric: true,
    labelAnchor: [0, 1.35, 0],
  }),
  ...DRONE_AND_ROBOT_PARTS,
];

const PART_MAP = new Map<string, StudioPartDefinition>(
  STUDIO_PARTS_LIBRARY.map((part) => [part.key, part])
);

export function getPartDefinition(libraryKey: string): StudioPartDefinition | undefined {
  return PART_MAP.get(libraryKey);
}

export function listLibraryKeys(): string[] {
  return STUDIO_PARTS_LIBRARY.map((p) => p.key);
}

export function getLibraryKeySet(): Set<string> {
  return new Set(PART_MAP.keys());
}

export function getLibraryPromptSummary(): string {
  return STUDIO_PARTS_LIBRARY.map(
    (p) =>
      `- "${p.key}": ${p.name} (category: ${p.category}, default approx ${p.defaultSizeMm.join("x")} mm${p.isGeneric ? ", generic shape" : ""})`
  ).join("\n");
}
