import type { PartSilhouetteSet, SilhouetteShape } from "./types";

function rect(x: number, y: number, w: number, h: number, style: SilhouetteShape["style"] = "solid", rx?: number): SilhouetteShape {
  return { kind: "rect", x, y, w, h, style, rx };
}

function circle(cx: number, cy: number, r: number, style: SilhouetteShape["style"] = "solid"): SilhouetteShape {
  return { kind: "circle", cx, cy, r, style };
}

function line(x1: number, y1: number, x2: number, y2: number, style: SilhouetteShape["style"] = "solid"): SilhouetteShape {
  return { kind: "line", x1, y1, x2, y2, style };
}

export const BASIC_BOX_SILHOUETTE: PartSilhouetteSet = {
  front: [rect(-0.5, -0.5, 1, 1, "solid")],
  top: [rect(-0.5, -0.5, 1, 1, "solid")],
  side: [rect(-0.5, -0.5, 1, 1, "solid")],
};

export const ROUND_CYLINDER_SILHOUETTE: PartSilhouetteSet = {
  isRound: true,
  front: [
    rect(-0.5, -0.5, 1, 1, "solid"),
    line(0, -0.56, 0, 0.56, "center"),
  ],
  top: [
    circle(0, 0, 0.5, "solid"),
    line(-0.56, 0, 0.56, 0, "center"),
    line(0, -0.56, 0, 0.56, "center"),
  ],
  side: [
    rect(-0.5, -0.5, 1, 1, "solid"),
    line(0, -0.56, 0, 0.56, "center"),
  ],
};

export const SPHERE_SILHOUETTE: PartSilhouetteSet = {
  isRound: true,
  front: [circle(0, 0, 0.5, "solid"), line(-0.56, 0, 0.56, 0, "center"), line(0, -0.56, 0, 0.56, "center")],
  top: [circle(0, 0, 0.5, "solid"), line(-0.56, 0, 0.56, 0, "center"), line(0, -0.56, 0, 0.56, "center")],
  side: [circle(0, 0, 0.5, "solid"), line(-0.56, 0, 0.56, 0, "center"), line(0, -0.56, 0, 0.56, "center")],
};

export const SILHOUETTES: Record<string, PartSilhouetteSet> = {
  arduino_uno: {
    front: [
      rect(-0.5, 0.1, 1, 0.4, "solid"), // PCB
      rect(-0.52, -0.35, 0.2, 0.45, "solid"), // USB port
      rect(-0.1, -0.05, 0.25, 0.15, "solid"), // MCU chip
      rect(0.28, -0.1, 0.18, 0.2, "solid"), // Headers
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.03),
      rect(-0.53, -0.22, 0.2, 0.26, "solid"), // USB-B
      rect(-0.52, 0.18, 0.18, 0.18, "solid"), // DC jack
      rect(-0.08, -0.08, 0.36, 0.16, "solid"), // DIP MCU
      rect(-0.32, -0.46, 0.72, 0.08, "solid"), // Digital header
      rect(-0.22, 0.38, 0.62, 0.08, "solid"), // Analog header
      circle(0.42, -0.38, 0.04, "solid"),
      circle(0.42, 0.38, 0.04, "solid"),
    ],
    side: [
      rect(-0.5, 0.1, 1, 0.4, "solid"),
      rect(-0.2, -0.38, 0.28, 0.48, "solid"), // USB height
      rect(0.18, -0.3, 0.2, 0.4, "solid"), // Barrel jack
    ],
  },
  arduino_nano: {
    front: [
      rect(-0.5, 0.0, 1, 0.35, "solid"),
      rect(-0.52, -0.22, 0.16, 0.24, "solid"), // Mini USB
      rect(-0.4, 0.35, 0.8, 0.15, "hidden"), // Pins
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.04),
      rect(-0.52, -0.18, 0.18, 0.36, "solid"), // USB
      rect(-0.1, -0.18, 0.22, 0.36, "solid"), // ATmega328P
      rect(-0.42, -0.45, 0.84, 0.09, "solid"),
      rect(-0.42, 0.36, 0.84, 0.09, "solid"),
    ],
    side: [
      rect(-0.5, 0.0, 1, 0.35, "solid"),
      rect(-0.18, -0.22, 0.36, 0.24, "solid"),
      rect(-0.42, 0.35, 0.84, 0.15, "hidden"),
    ],
  },
  esp32_devkit: {
    front: [
      rect(-0.5, 0.15, 1, 0.35, "solid"),
      rect(-0.18, -0.25, 0.46, 0.4, "solid"), // RF shield
      rect(-0.52, -0.05, 0.12, 0.2, "solid"), // Micro USB
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.04),
      rect(-0.16, -0.34, 0.48, 0.68, "solid"), // Metallic RF can
      rect(-0.52, -0.14, 0.16, 0.28, "solid"), // USB
      rect(0.32, -0.32, 0.16, 0.64, "solid"), // Antenna area
      rect(-0.44, -0.46, 0.88, 0.07, "solid"),
      rect(-0.44, 0.39, 0.88, 0.07, "solid"),
    ],
    side: [
      rect(-0.5, 0.15, 1, 0.35, "solid"),
      rect(-0.34, -0.25, 0.68, 0.4, "solid"),
    ],
  },
  raspberry_pi_pico: {
    front: [
      rect(-0.5, 0.1, 1, 0.4, "solid"),
      rect(-0.52, -0.12, 0.14, 0.22, "solid"), // Micro USB
      rect(-0.08, -0.08, 0.18, 0.18, "solid"), // RP2040
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.04),
      rect(-0.52, -0.16, 0.16, 0.32, "solid"),
      rect(-0.1, -0.16, 0.2, 0.32, "solid"),
      rect(-0.46, -0.44, 0.92, 0.09, "solid"),
      rect(-0.46, 0.35, 0.92, 0.09, "solid"),
    ],
    side: [
      rect(-0.5, 0.1, 1, 0.4, "solid"),
      rect(-0.16, -0.12, 0.32, 0.22, "solid"),
    ],
  },
  hc_sr04: {
    front: [
      rect(-0.5, -0.48, 1, 0.82, "solid", 0.04), // PCB
      circle(-0.26, -0.07, 0.22, "solid"), // Left transducer
      circle(0.26, -0.07, 0.22, "solid"), // Right transducer
      circle(-0.26, -0.07, 0.12, "hidden"),
      circle(0.26, -0.07, 0.12, "hidden"),
      line(-0.26, -0.35, -0.26, 0.22, "center"),
      line(0.26, -0.35, 0.26, 0.22, "center"),
      rect(-0.12, 0.34, 0.24, 0.16, "solid"), // 4-pin header
    ],
    top: [
      rect(-0.5, 0.1, 1, 0.4, "solid"), // PCB
      rect(-0.46, -0.5, 0.4, 0.6, "solid"), // Transducer L
      rect(0.06, -0.5, 0.4, 0.6, "solid"), // Transducer R
    ],
    side: [
      rect(0.1, -0.48, 0.4, 0.82, "solid"),
      rect(-0.5, -0.34, 0.6, 0.56, "solid"),
      line(-0.54, -0.06, 0.54, -0.06, "center"),
    ],
  },
  ir_obstacle: {
    front: [
      rect(-0.5, -0.4, 1, 0.8, "solid"),
      circle(-0.22, 0, 0.15, "solid"),
      circle(0.22, 0, 0.15, "solid"),
    ],
    top: [
      rect(-0.5, -0.2, 1, 0.7, "solid"),
      rect(-0.32, -0.5, 0.22, 0.3, "solid"),
      rect(0.1, -0.5, 0.22, 0.3, "solid"),
      rect(-0.14, 0.0, 0.28, 0.24, "solid"), // Trim pot
    ],
    side: [
      rect(-0.2, -0.4, 0.7, 0.8, "solid"),
      rect(-0.5, -0.15, 0.3, 0.3, "solid"),
    ],
  },
  mpu6050: {
    front: [
      rect(-0.5, 0.0, 1, 0.5, "solid"),
      rect(-0.16, -0.22, 0.32, 0.22, "solid"),
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.05),
      rect(-0.16, -0.16, 0.32, 0.32, "solid"),
      rect(-0.42, -0.44, 0.84, 0.12, "solid"),
      circle(-0.38, 0.34, 0.08, "solid"),
      circle(0.38, 0.34, 0.08, "solid"),
    ],
    side: [
      rect(-0.5, 0.0, 1, 0.5, "solid"),
      rect(-0.16, -0.22, 0.32, 0.22, "solid"),
    ],
  },
  l298n: {
    front: [
      rect(-0.5, 0.2, 1, 0.3, "solid"), // PCB
      rect(-0.28, -0.48, 0.56, 0.68, "solid"), // Heatsink
      line(-0.14, -0.48, -0.14, 0.2, "solid"),
      line(0, -0.48, 0, 0.2, "solid"),
      line(0.14, -0.48, 0.14, 0.2, "solid"),
      rect(-0.48, -0.08, 0.18, 0.28, "solid"), // Terminal block L
      rect(0.3, -0.08, 0.18, 0.28, "solid"), // Terminal block R
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.03),
      rect(-0.28, -0.24, 0.56, 0.48, "solid"), // Heatsink
      rect(-0.48, -0.2, 0.16, 0.4, "solid"),
      rect(0.32, -0.2, 0.16, 0.4, "solid"),
      rect(-0.18, 0.32, 0.36, 0.14, "solid"),
    ],
    side: [
      rect(-0.5, 0.2, 1, 0.3, "solid"),
      rect(-0.24, -0.48, 0.48, 0.68, "solid"),
    ],
  },
  sg90_servo: {
    front: [
      rect(-0.36, -0.22, 0.72, 0.72, "solid"), // Body
      rect(-0.5, -0.04, 1.0, 0.1, "solid"), // Mounting ears
      rect(-0.18, -0.42, 0.36, 0.2, "solid"), // Gear dome
      rect(-0.08, -0.5, 0.16, 0.08, "solid"), // Output shaft
    ],
    top: [
      rect(-0.36, -0.5, 0.72, 1.0, "solid"),
      rect(-0.5, -0.5, 1.0, 1.0, "hidden"),
      circle(0, -0.18, 0.24, "solid"), // Gear boss
      rect(-0.08, -0.48, 0.16, 0.58, "solid", 0.08), // Servo horn
      line(-0.3, -0.18, 0.3, -0.18, "center"),
    ],
    side: [
      rect(-0.5, -0.22, 1.0, 0.72, "solid"),
      rect(-0.32, -0.42, 0.46, 0.2, "solid"),
      rect(-0.18, -0.5, 0.18, 0.08, "solid"),
    ],
  },
  n20_motor: {
    isRound: true,
    front: [
      rect(-0.5, -0.4, 0.72, 0.8, "solid"), // Gearbox + motor
      rect(0.22, -0.12, 0.28, 0.24, "solid"), // D-shaft
      line(-0.54, 0, 0.54, 0, "center"),
    ],
    top: [
      rect(-0.5, -0.42, 0.72, 0.84, "solid"),
      rect(0.22, -0.12, 0.28, 0.24, "solid"),
      line(-0.54, 0, 0.54, 0, "center"),
    ],
    side: [
      rect(-0.42, -0.4, 0.84, 0.8, "solid"),
      circle(0, 0, 0.14, "solid"),
      line(-0.48, 0, 0.48, 0, "center"),
      line(0, -0.48, 0, 0.48, "center"),
    ],
  },
  wheel: {
    isRound: true,
    front: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.08),
      line(0, -0.54, 0, 0.54, "center"),
      line(-0.54, 0, 0.54, 0, "center"),
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.08),
      line(0, -0.54, 0, 0.54, "center"),
    ],
    side: [
      circle(0, 0, 0.5, "solid"),
      circle(0, 0, 0.34, "solid"),
      circle(0, 0, 0.1, "solid"),
      line(-0.56, 0, 0.56, 0, "center"),
      line(0, -0.56, 0, 0.56, "center"),
    ],
  },
  cell_18650: {
    isRound: true,
    front: [
      rect(-0.46, -0.5, 0.92, 1.0, "solid", 0.06),
      rect(0.46, -0.2, 0.06, 0.4, "solid"), // Positive button
      line(-0.54, 0, 0.54, 0, "center"),
    ],
    top: [
      rect(-0.46, -0.5, 0.92, 1.0, "solid", 0.06),
      rect(0.46, -0.2, 0.06, 0.4, "solid"),
      line(-0.54, 0, 0.54, 0, "center"),
    ],
    side: [
      circle(0, 0, 0.5, "solid"),
      circle(0, 0, 0.18, "solid"),
      line(-0.56, 0, 0.56, 0, "center"),
      line(0, -0.56, 0, 0.56, "center"),
    ],
  },
  holder_18650: {
    front: [
      rect(-0.5, -0.5, 1, 1, "solid"),
      rect(-0.42, -0.35, 0.84, 0.65, "hidden"),
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid"),
      rect(-0.42, -0.32, 0.84, 0.64, "solid"),
      line(-0.42, 0, 0.42, 0, "center"),
    ],
    side: [
      rect(-0.5, -0.5, 1, 1, "solid"),
      circle(0, -0.05, 0.36, "hidden"),
    ],
  },
  breadboard: {
    front: [rect(-0.5, -0.5, 1, 1, "solid")],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid"),
      line(-0.48, -0.34, 0.48, -0.34, "hidden"),
      line(-0.48, 0.34, 0.48, 0.34, "hidden"),
      line(-0.48, 0, 0.48, 0, "center"),
    ],
    side: [rect(-0.5, -0.5, 1, 1, "solid")],
  },
  chassis_plate: {
    front: [rect(-0.5, -0.5, 1, 1, "solid")],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.08),
      circle(-0.4, -0.36, 0.04, "solid"),
      circle(0.4, -0.36, 0.04, "solid"),
      circle(-0.4, 0.36, 0.04, "solid"),
      circle(0.4, 0.36, 0.04, "solid"),
    ],
    side: [rect(-0.5, -0.5, 1, 1, "solid")],
  },
  standoff: ROUND_CYLINDER_SILHOUETTE,
  screw: ROUND_CYLINDER_SILHOUETTE,
  wire: {
    front: [line(-0.5, 0, 0.5, 0, "solid")],
    top: [line(-0.5, 0, 0.5, 0, "solid")],
    side: [line(-0.5, 0, 0.5, 0, "solid")],
  },
  battery_box: BASIC_BOX_SILHOUETTE,
  switch: {
    front: [rect(-0.5, -0.1, 1, 0.6, "solid"), rect(-0.22, -0.5, 0.44, 0.4, "solid")],
    top: [rect(-0.5, -0.5, 1, 1, "solid"), rect(-0.25, -0.25, 0.5, 0.5, "solid")],
    side: [rect(-0.5, -0.1, 1, 0.6, "solid"), rect(-0.22, -0.5, 0.44, 0.4, "solid")],
  },
  box: BASIC_BOX_SILHOUETTE,
  plate: BASIC_BOX_SILHOUETTE,
  cylinder: ROUND_CYLINDER_SILHOUETTE,
  sphere: SPHERE_SILHOUETTE,
  tube: ROUND_CYLINDER_SILHOUETTE,
  wing_plate: {
    front: [
      rect(-0.5, -0.35, 1, 0.7, "solid", 0.08),
      line(-0.5, 0, 0.5, 0, "center"),
    ],
    top: [
      rect(-0.5, -0.5, 1, 1, "solid", 0.1),
      rect(-0.5, -0.5, 0.08, 1, "solid"),
      rect(0.42, -0.5, 0.08, 1, "solid"),
    ],
    side: [
      rect(-0.5, -0.35, 1, 0.7, "solid", 0.2),
      line(-0.5, 0, 0.5, 0, "center"),
    ],
  },
  axle: {
    isRound: true,
    front: [
      rect(-0.5, -0.4, 1, 0.8, "solid"),
      line(-0.54, 0, 0.54, 0, "center"),
    ],
    top: [
      rect(-0.5, -0.4, 1, 0.8, "solid"),
      line(-0.54, 0, 0.54, 0, "center"),
    ],
    side: [
      circle(0, 0, 0.45, "solid"),
      line(-0.56, 0, 0.56, 0, "center"),
      line(0, -0.56, 0, 0.56, "center"),
    ],
  },
  shell_body: {
    front: [
      rect(-0.5, 0.0, 1, 0.5, "solid", 0.08),
      rect(-0.28, -0.45, 0.56, 0.45, "solid", 0.18),
    ],
    top: [
      rect(-0.5, -0.45, 1, 0.9, "solid", 0.18),
      rect(-0.24, -0.24, 0.48, 0.48, "hidden", 0.2),
      line(-0.54, 0, 0.54, 0, "center"),
    ],
    side: [
      rect(-0.5, 0.0, 1, 0.5, "solid", 0.1),
      rect(-0.22, -0.45, 0.48, 0.45, "solid", 0.22),
    ],
  },
};

import { EXTRA_SILHOUETTES } from "./drone-and-robot-pack";

export function getSilhouetteForKey(key: string): PartSilhouetteSet {
  return SILHOUETTES[key] ?? EXTRA_SILHOUETTES[key] ?? BASIC_BOX_SILHOUETTE;
}
