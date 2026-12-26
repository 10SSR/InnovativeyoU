import type { PartSilhouetteSet, StudioPartDefinition } from "./types";

const BOX_SIL: PartSilhouetteSet = {
  front: [{ kind: "rect", x: -0.5, y: -0.5, w: 1, h: 1, style: "solid" }],
  top: [{ kind: "rect", x: -0.5, y: -0.5, w: 1, h: 1, style: "solid" }],
  side: [{ kind: "rect", x: -0.5, y: -0.5, w: 1, h: 1, style: "solid" }],
};

const CYL_SIL: PartSilhouetteSet = {
  isRound: true,
  front: [
    { kind: "rect", x: -0.5, y: -0.5, w: 1, h: 1, style: "solid" },
    { kind: "line", x1: 0, y1: -0.56, x2: 0, y2: 0.56, style: "center" },
  ],
  top: [
    { kind: "circle", cx: 0, cy: 0, r: 0.5, style: "solid" },
    { kind: "line", x1: -0.56, y1: 0, x2: 0.56, y2: 0, style: "center" },
    { kind: "line", x1: 0, y1: -0.56, x2: 0, y2: 0.56, style: "center" },
  ],
  side: [
    { kind: "rect", x: -0.5, y: -0.5, w: 1, h: 1, style: "solid" },
    { kind: "line", x1: 0, y1: -0.56, x2: 0, y2: 0.56, style: "center" },
  ],
};

export interface ExtendedPartMeta {
  /** Typical mass estimate in grams (verified: false). */
  estimatedMassG: number;
  /** Data source label. */
  source: string;
  /** Whether dimensions/mass are verified against a physical unit or official CAD. */
  verified: boolean;
}

const TYPICAL_SOURCE = "Typical class dimensions — check the datasheet";

export const EXTENDED_PART_META: Record<string, ExtendedPartMeta> = {
  // Drone & multirotor pack
  frame_x_quad: { estimatedMassG: 110, source: TYPICAL_SOURCE, verified: false },
  frame_arm: { estimatedMassG: 14, source: TYPICAL_SOURCE, verified: false },
  canopy: { estimatedMassG: 18, source: TYPICAL_SOURCE, verified: false },
  motor_brushless: { estimatedMassG: 32, source: "Typical 2207/2306 stator class — check datasheet", verified: false },
  motor_coreless_8520: { estimatedMassG: 5, source: "Typical 8520 brushed coreless — check datasheet", verified: false },
  propeller: { estimatedMassG: 4.5, source: "Typical 5-inch tri-blade prop — check datasheet", verified: false },
  esc_4in1: { estimatedMassG: 12, source: TYPICAL_SOURCE, verified: false },
  esc_single: { estimatedMassG: 6, source: TYPICAL_SOURCE, verified: false },
  flight_controller_board: { estimatedMassG: 7, source: "Typical 30.5×30.5 / 20×20 stack FC — check datasheet", verified: false },
  pdb: { estimatedMassG: 6, source: TYPICAL_SOURCE, verified: false },
  battery_lipo: { estimatedMassG: 180, source: "Typical 4S 1500mAh LiPo — check datasheet", verified: false },
  xt60: { estimatedMassG: 7, source: TYPICAL_SOURCE, verified: false },
  battery_strap: { estimatedMassG: 5, source: TYPICAL_SOURCE, verified: false },
  fpv_camera: { estimatedMassG: 8, source: "Typical micro FPV camera (19×19mm) — check datasheet", verified: false },
  vtx: { estimatedMassG: 6, source: TYPICAL_SOURCE, verified: false },
  receiver: { estimatedMassG: 2, source: "Typical ELRS/2.4GHz nano receiver — check datasheet", verified: false },
  antenna: { estimatedMassG: 4, source: TYPICAL_SOURCE, verified: false },
  gps_module: { estimatedMassG: 10, source: "Typical M8/M10 compact GPS — check datasheet", verified: false },
  buzzer: { estimatedMassG: 3, source: TYPICAL_SOURCE, verified: false },
  led_strip: { estimatedMassG: 2, source: TYPICAL_SOURCE, verified: false },
  landing_gear: { estimatedMassG: 8, source: TYPICAL_SOURCE, verified: false },
  // Robotics & mechanical pack
  chassis_plate_acrylic: { estimatedMassG: 95, source: TYPICAL_SOURCE, verified: false },
  caster_ball: { estimatedMassG: 15, source: TYPICAL_SOURCE, verified: false },
  servo_horn: { estimatedMassG: 1.5, source: TYPICAL_SOURCE, verified: false },
  arm_link: { estimatedMassG: 22, source: TYPICAL_SOURCE, verified: false },
  gripper: { estimatedMassG: 35, source: TYPICAL_SOURCE, verified: false },
  bearing: { estimatedMassG: 12, source: "Typical 608ZZ / flange bearing — check datasheet", verified: false },
  gear: { estimatedMassG: 8, source: TYPICAL_SOURCE, verified: false },
  pulley: { estimatedMassG: 7, source: "Typical GT2 20T pulley — check datasheet", verified: false },
  timing_belt: { estimatedMassG: 6, source: TYPICAL_SOURCE, verified: false },
  bracket_L: { estimatedMassG: 9, source: TYPICAL_SOURCE, verified: false },
  screw_M3: { estimatedMassG: 1.2, source: TYPICAL_SOURCE, verified: false },
  nut: { estimatedMassG: 0.5, source: TYPICAL_SOURCE, verified: false },
  washer: { estimatedMassG: 0.2, source: TYPICAL_SOURCE, verified: false },
  // Existing parts approximate masses
  arduino_uno: { estimatedMassG: 25, source: TYPICAL_SOURCE, verified: false },
  arduino_nano: { estimatedMassG: 7, source: TYPICAL_SOURCE, verified: false },
  esp32_devkit: { estimatedMassG: 10, source: TYPICAL_SOURCE, verified: false },
  raspberry_pi_pico: { estimatedMassG: 4, source: TYPICAL_SOURCE, verified: false },
  hc_sr04: { estimatedMassG: 9, source: TYPICAL_SOURCE, verified: false },
  ir_obstacle: { estimatedMassG: 4, source: TYPICAL_SOURCE, verified: false },
  mpu6050: { estimatedMassG: 2.5, source: TYPICAL_SOURCE, verified: false },
  l298n: { estimatedMassG: 26, source: TYPICAL_SOURCE, verified: false },
  sg90_servo: { estimatedMassG: 9, source: TYPICAL_SOURCE, verified: false },
  n20_motor: { estimatedMassG: 10, source: TYPICAL_SOURCE, verified: false },
  wheel: { estimatedMassG: 28, source: TYPICAL_SOURCE, verified: false },
  cell_18650: { estimatedMassG: 46, source: TYPICAL_SOURCE, verified: false },
  holder_18650: { estimatedMassG: 12, source: TYPICAL_SOURCE, verified: false },
  breadboard: { estimatedMassG: 78, source: TYPICAL_SOURCE, verified: false },
  chassis_plate: { estimatedMassG: 90, source: TYPICAL_SOURCE, verified: false },
  standoff: { estimatedMassG: 2.5, source: TYPICAL_SOURCE, verified: false },
  screw: { estimatedMassG: 1.0, source: TYPICAL_SOURCE, verified: false },
  wire: { estimatedMassG: 1.5, source: TYPICAL_SOURCE, verified: false },
  battery_box: { estimatedMassG: 45, source: TYPICAL_SOURCE, verified: false },
  switch: { estimatedMassG: 4, source: TYPICAL_SOURCE, verified: false },
  wing_plate: { estimatedMassG: 14, source: TYPICAL_SOURCE, verified: false },
  axle: { estimatedMassG: 16, source: TYPICAL_SOURCE, verified: false },
  shell_body: { estimatedMassG: 42, source: TYPICAL_SOURCE, verified: false },
};

export function getEstimatedMassG(libraryKey: string): number {
  return EXTENDED_PART_META[libraryKey]?.estimatedMassG ?? 15;
}

export const MOTOR_BRUSHLESS_PRESETS = {
  "2207": { statorDiaMm: 22, statorHeightMm: 7, outerDiaMm: 27.5, totalHeightMm: 31, verified: false as const },
  "2306": { statorDiaMm: 23, statorHeightMm: 6, outerDiaMm: 28.5, totalHeightMm: 30, verified: false as const },
  "1404": { statorDiaMm: 14, statorHeightMm: 4, outerDiaMm: 18, totalHeightMm: 16, verified: false as const },
  "1103": { statorDiaMm: 11, statorHeightMm: 3, outerDiaMm: 14, totalHeightMm: 13, verified: false as const },
};

const X_FRAME_SILHOUETTE: PartSilhouetteSet = {
  front: [
    { kind: "rect", x: -0.5, y: 0.25, w: 1, h: 0.25, style: "solid" },
    { kind: "rect", x: -0.22, y: -0.45, w: 0.44, h: 0.15, style: "solid" },
    { kind: "line", x1: -0.18, y1: -0.3, x2: -0.18, y2: 0.25, style: "solid" },
    { kind: "line", x1: 0.18, y1: -0.3, x2: 0.18, y2: 0.25, style: "solid" },
  ],
  top: [
    { kind: "rect", x: -0.18, y: -0.22, w: 0.36, h: 0.44, style: "solid", rx: 0.08 },
    { kind: "line", x1: -0.48, y1: -0.48, x2: 0.48, y2: 0.48, style: "solid" },
    { kind: "line", x1: 0.48, y1: -0.48, x2: -0.48, y2: 0.48, style: "solid" },
    { kind: "circle", cx: -0.4, cy: -0.4, r: 0.09, style: "solid" },
    { kind: "circle", cx: 0.4, cy: -0.4, r: 0.09, style: "solid" },
    { kind: "circle", cx: -0.4, cy: 0.4, r: 0.09, style: "solid" },
    { kind: "circle", cx: 0.4, cy: 0.4, r: 0.09, style: "solid" },
    { kind: "line", x1: -0.52, y1: 0, x2: 0.52, y2: 0, style: "center" },
    { kind: "line", x1: 0, y1: -0.52, x2: 0, y2: 0.52, style: "center" },
  ],
  side: [
    { kind: "rect", x: -0.5, y: 0.25, w: 1, h: 0.25, style: "solid" },
    { kind: "rect", x: -0.22, y: -0.45, w: 0.44, h: 0.15, style: "solid" },
  ],
};

const PROP_SILHOUETTE: PartSilhouetteSet = {
  isRound: true,
  front: [
    { kind: "rect", x: -0.5, y: -0.1, w: 1, h: 0.2, style: "solid" },
    { kind: "rect", x: -0.08, y: -0.5, w: 0.16, h: 1, style: "solid" },
  ],
  top: [
    { kind: "circle", cx: 0, cy: 0, r: 0.5, style: "hidden" },
    { kind: "circle", cx: 0, cy: 0, r: 0.1, style: "solid" },
    { kind: "line", x1: 0, y1: 0, x2: 0, y2: -0.48, style: "solid" },
    { kind: "line", x1: 0, y1: 0, x2: 0.42, y2: 0.24, style: "solid" },
    { kind: "line", x1: 0, y1: 0, x2: -0.42, y2: 0.24, style: "solid" },
  ],
  side: [
    { kind: "rect", x: -0.5, y: -0.1, w: 1, h: 0.2, style: "solid" },
    { kind: "rect", x: -0.08, y: -0.5, w: 0.16, h: 1, style: "solid" },
  ],
};

const STACK_BOARD_SILHOUETTE: PartSilhouetteSet = {
  front: [
    { kind: "rect", x: -0.5, y: -0.2, w: 1, h: 0.4, style: "solid" },
    { kind: "rect", x: -0.16, y: -0.45, w: 0.32, h: 0.25, style: "solid" },
  ],
  top: [
    { kind: "rect", x: -0.5, y: -0.5, w: 1, h: 1, style: "solid", rx: 0.08 },
    { kind: "rect", x: -0.18, y: -0.18, w: 0.36, h: 0.36, style: "solid" },
    { kind: "circle", cx: -0.38, cy: -0.38, r: 0.06, style: "solid" },
    { kind: "circle", cx: 0.38, cy: -0.38, r: 0.06, style: "solid" },
    { kind: "circle", cx: -0.38, cy: 0.38, r: 0.06, style: "solid" },
    { kind: "circle", cx: 0.38, cy: 0.38, r: 0.06, style: "solid" },
  ],
  side: [
    { kind: "rect", x: -0.5, y: -0.2, w: 1, h: 0.4, style: "solid" },
    { kind: "rect", x: -0.16, y: -0.45, w: 0.32, h: 0.25, style: "solid" },
  ],
};

export const EXTRA_SILHOUETTES: Record<string, PartSilhouetteSet> = {
  frame_x_quad: X_FRAME_SILHOUETTE,
  frame_arm: BOX_SIL,
  canopy: BOX_SIL,
  motor_brushless: CYL_SIL,
  motor_coreless_8520: CYL_SIL,
  propeller: PROP_SILHOUETTE,
  esc_4in1: STACK_BOARD_SILHOUETTE,
  esc_single: BOX_SIL,
  flight_controller_board: STACK_BOARD_SILHOUETTE,
  pdb: STACK_BOARD_SILHOUETTE,
  battery_lipo: BOX_SIL,
  xt60: BOX_SIL,
  battery_strap: BOX_SIL,
  fpv_camera: {
    front: [
      { kind: "rect", x: -0.48, y: -0.48, w: 0.96, h: 0.96, style: "solid", rx: 0.08 },
      { kind: "circle", cx: 0, cy: 0, r: 0.34, style: "solid" },
      { kind: "circle", cx: 0, cy: 0, r: 0.2, style: "hidden" },
    ],
    top: BOX_SIL.top,
    side: BOX_SIL.side,
  },
  vtx: STACK_BOARD_SILHOUETTE,
  receiver: BOX_SIL,
  antenna: CYL_SIL,
  gps_module: {
    front: BOX_SIL.front,
    top: [
      { kind: "rect", x: -0.5, y: -0.5, w: 1, h: 1, style: "solid", rx: 0.12 },
      { kind: "rect", x: -0.35, y: -0.35, w: 0.7, h: 0.7, style: "solid" },
    ],
    side: BOX_SIL.side,
  },
  buzzer: CYL_SIL,
  led_strip: BOX_SIL,
  landing_gear: BOX_SIL,
  chassis_plate_acrylic: BOX_SIL,
  caster_ball: CYL_SIL,
  servo_horn: BOX_SIL,
  arm_link: BOX_SIL,
  gripper: BOX_SIL,
  bearing: CYL_SIL,
  gear: CYL_SIL,
  pulley: CYL_SIL,
  timing_belt: BOX_SIL,
  bracket_L: BOX_SIL,
  screw_M3: CYL_SIL,
  nut: CYL_SIL,
  washer: CYL_SIL,
};

function makePart(
  partial: Omit<StudioPartDefinition, "skuKey" | "slugHint" | "silhouettes">
): StudioPartDefinition {
  return {
    ...partial,
    skuKey: null,
    slugHint: null,
    silhouettes: EXTRA_SILHOUETTES[partial.key] ?? BOX_SIL,
  };
}

export const DRONE_AND_ROBOT_PARTS: StudioPartDefinition[] = [
  // Drone / multirotor pack
  makePart({ key: "frame_x_quad", name: "X-quad carbon frame", category: "structure", defaultSizeMm: [185, 32, 185], isGeneric: false, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "frame_arm", name: "Carbon quad arm", category: "structure", defaultSizeMm: [110, 5, 16], isGeneric: true, labelAnchor: [0, 1.6, 0] }),
  makePart({ key: "canopy", name: "Protective canopy shell", category: "structure", defaultSizeMm: [72, 34, 42], isGeneric: true, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "motor_brushless", name: "Brushless outrunner motor (2207 class)", category: "actuator", defaultSizeMm: [28, 30, 28], isGeneric: false, labelAnchor: [0, 1.25, 0], animationHint: "rotate_y" }),
  makePart({ key: "motor_coreless_8520", name: "8520 coreless micro motor", category: "actuator", defaultSizeMm: [8.5, 20, 8.5], isGeneric: false, labelAnchor: [0, 1.25, 0], animationHint: "rotate_y" }),
  makePart({ key: "propeller", name: "3-blade propeller", category: "actuator", defaultSizeMm: [127, 10, 127], isGeneric: false, labelAnchor: [0, 1.5, 0], animationHint: "rotate_y" }),
  makePart({ key: "esc_4in1", name: "4-in-1 ESC board (30.5×30.5)", category: "driver", defaultSizeMm: [36, 7, 36], isGeneric: false, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "esc_single", name: "Single brushless ESC", category: "driver", defaultSizeMm: [28, 6, 14], isGeneric: false, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "flight_controller_board", name: "Flight controller (30.5×30.5)", category: "controller", defaultSizeMm: [36, 8, 36], isGeneric: false, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "pdb", name: "Power distribution board", category: "power", defaultSizeMm: [36, 4, 36], isGeneric: false, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "battery_lipo", name: "LiPo battery pack (4S 1500mAh class)", category: "power", defaultSizeMm: [75, 32, 35], isGeneric: false, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "xt60", name: "XT60 power connector", category: "wiring", defaultSizeMm: [16, 16, 8], isGeneric: false, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "battery_strap", name: "Hook-and-loop battery strap", category: "fastener", defaultSizeMm: [82, 36, 18], isGeneric: true, labelAnchor: [0, 1.2, 0] }),
  makePart({ key: "fpv_camera", name: "Micro FPV camera", category: "sensor", defaultSizeMm: [19, 19, 21], isGeneric: false, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "vtx", name: "Video transmitter (VTX)", category: "wiring", defaultSizeMm: [28, 6, 20], isGeneric: false, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "receiver", name: "Radio receiver (2.4GHz / ELRS)", category: "controller", defaultSizeMm: [18, 4, 12], isGeneric: false, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "antenna", name: "FPV / RC antenna", category: "wiring", defaultSizeMm: [12, 48, 12], isGeneric: false, labelAnchor: [0, 1.2, 0] }),
  makePart({ key: "gps_module", name: "Compact GPS module", category: "sensor", defaultSizeMm: [22, 8, 22], isGeneric: false, labelAnchor: [0, 1.35, 0] }),
  makePart({ key: "buzzer", name: "Lost-model buzzer", category: "actuator", defaultSizeMm: [12, 9, 12], isGeneric: false, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "led_strip", name: "Addressable LED strip", category: "wiring", defaultSizeMm: [40, 3, 10], isGeneric: true, labelAnchor: [0, 1.6, 0] }),
  makePart({ key: "landing_gear", name: "Landing gear skid foot", category: "structure", defaultSizeMm: [14, 16, 14], isGeneric: true, labelAnchor: [0, 1.3, 0] }),
  // Robotics & mechanical pack
  makePart({ key: "chassis_plate_acrylic", name: "Acrylic chassis plate", category: "structure", defaultSizeMm: [200, 4, 120], isGeneric: true, labelAnchor: [0, 1.8, 0] }),
  makePart({ key: "caster_ball", name: "Omnidirectional caster ball", category: "actuator", defaultSizeMm: [22, 24, 22], isGeneric: true, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "servo_horn", name: "Servo horn arm", category: "actuator", defaultSizeMm: [30, 5, 8], isGeneric: true, labelAnchor: [0, 1.5, 0] }),
  makePart({ key: "arm_link", name: "Robot arm link", category: "structure", defaultSizeMm: [90, 14, 18], isGeneric: true, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "gripper", name: "Parallel jaw gripper", category: "actuator", defaultSizeMm: [54, 22, 42], isGeneric: true, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "bearing", name: "Ball bearing (608 class)", category: "fastener", defaultSizeMm: [22, 7, 22], isGeneric: true, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "gear", name: "Spur gear", category: "actuator", defaultSizeMm: [36, 8, 36], isGeneric: true, labelAnchor: [0, 1.4, 0], animationHint: "rotate_y" }),
  makePart({ key: "pulley", name: "Timing belt pulley", category: "actuator", defaultSizeMm: [20, 16, 20], isGeneric: true, labelAnchor: [0, 1.35, 0], animationHint: "rotate_y" }),
  makePart({ key: "timing_belt", name: "GT2 timing belt loop", category: "wiring", defaultSizeMm: [90, 6, 28], isGeneric: true, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "bracket_L", name: "L-shaped mounting bracket", category: "structure", defaultSizeMm: [25, 25, 20], isGeneric: true, labelAnchor: [0, 1.3, 0] }),
  makePart({ key: "screw_M3", name: "M3 socket cap screw", category: "fastener", defaultSizeMm: [6, 12, 6], isGeneric: true, labelAnchor: [0, 1.4, 0] }),
  makePart({ key: "nut", name: "M3 hex nut", category: "fastener", defaultSizeMm: [6, 3, 6], isGeneric: true, labelAnchor: [0, 1.5, 0] }),
  makePart({ key: "washer", name: "M3 flat washer", category: "fastener", defaultSizeMm: [7, 1, 7], isGeneric: true, labelAnchor: [0, 1.8, 0] }),
];
