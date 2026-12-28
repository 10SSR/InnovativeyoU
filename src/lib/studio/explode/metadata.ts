import type { DesignSpec, SpecPart } from "../spec-schema";
import type { FreeformShape } from "../spec-v2";
import type { AssemblyGroup, AssemblyLayer, PartAssemblyMeta } from "./types";

/**
 * Shortens verbose part labels for clean 3D viewport badges while preserving
 * full technical names for tooltips and the parts list.
 * Examples:
 *  - "Suggested Prop 1 (CW)" -> "Prop 1 CW"
 *  - "Flight Controller Board" -> "Flight Ctrl"
 *  - "HC-SR04 Ultrasonic Sensor" -> "Ultrasonic"
 */
export function shortenPartLabel(raw: string): string {
  let s = raw
    .replace(/\bSuggested\b\s*/gi, "")
    .replace(/\s*\(\s*(CW|CCW)\s*\)/gi, " $1")
    .replace(/\bBrushless\s+Motor\b/gi, "Motor")
    .replace(/\bFlight\s+Controller(?:\s+Board)?\b/gi, "FC")
    .replace(/\bPower\s+Distribution\s+Board\b/gi, "PDB")
    .replace(/\bCarbon(?:\s+Fiber)?\s+Frame\b/gi, "Frame")
    .replace(/\bBattery\s+Strap\b/gi, "Strap")
    .replace(/\bLiPo\s+Battery\b/gi, "Battery")
    .replace(/\bUltrasonic\s+Sensor\b/gi, "Ultrasonic")
    .replace(/\bMotor\s+Driver\b/gi, "Driver")
    .replace(/\bElectronic\s+Speed\s+Controller\b/gi, "ESC")
    .replace(/\bLanding\s+Gear\b/gi, "Landing")
    .replace(/\bCamera\s+Gimbal\b/gi, "Gimbal")
    .replace(/\bMicro\s+Servo\b/gi, "Servo")
    .replace(/\bInner\s+Hull\s+Floor\s+Plate\b/gi, "Hull Plate")
    .replace(/\bLeft\s+Track\s+Geared\s+Motor\b/gi, "Motor L")
    .replace(/\bRight\s+Track\s+Geared\s+Motor\b/gi, "Motor R")
    .replace(/\bDual\s+Track\s+Motor\s+Driver\s*\(L298N\)/gi, "L298N Driver")
    .replace(/\bESP32\s+Tank\s+Controller\b/gi, "ESP32")
    .replace(/\b18650\s+Track\s+Drive\s+Battery\b/gi, "Battery")
    .replace(/\bTurret\s+Traverse\s+Servo\b/gi, "Turret Servo")
    .replace(/\bESP32\s+Receiver\s*\/\s*Controller\b/gi, "ESP32")
    .replace(/\bLiPo\s+Flight\s+Battery\b/gi, "LiPo Battery")
    .replace(/\bAvionics\s+Controller\b/gi, "Avionics FC")
    .replace(/\bArduino\s+Nano\s+Controller\b/gi, "Arduino Nano")
    .replace(/\bParallel\s+Jaw\s+Gripper\b/gi, "Gripper")
    .replace(/\bPropeller\b/gi, "Prop")
    .replace(/\s+/g, " ")
    .trim();

  if (s.length > 18) {
    s = s.slice(0, 17).trimEnd() + "…";
  }
  return s || raw.slice(0, 16);
}

export function classifySpecPart(part: SpecPart): {
  group: AssemblyGroup;
  layer: AssemblyLayer;
} {
  const k = `${part.libraryKey} ${part.label} ${part.role}`.toLowerCase();

  if (/propeller|\bprop\b/.test(k)) return { group: "propulsion", layer: "mechanical" };
  if (/wheel|axle|track|hub/.test(k) && !/motor|servo|driver|esc|battery|sensor|switch|mcu|esp32|arduino/.test(k)) {
    return { group: "drivetrain", layer: "mechanical" };
  }
  if (/landing|skid|foot|stand/.test(k)) return { group: "landing", layer: "mechanical" };
  if (/frame|chassis|plate|arm|beam|bracket|joint|base|link|palm|rib|strut/.test(k) && !/controller|driver|battery|motor|servo|sensor|switch/.test(k)) {
    return { group: "frame", layer: "mechanical" };
  }
  if (/wire|cable|harness|connector|xt60/.test(k)) return { group: "electronics", layer: "wiring" };
  if (/battery|lipo|18650|cell|power_bank|strap|psu/.test(k)) return { group: "power", layer: "electronics" };
  if (/camera|gimbal|ultrasonic|hc-?sr04|lidar|sensor|gps|radar|ir_|dht|bme|mq2|rfid|ldr|pir|soil/.test(k)) {
    return { group: "payload", layer: "electronics" };
  }
  // ALL powered actuators (motors, brushless motors, servos) belong to electronics + wiring view!
  if (/motor_brushless|brushless|n20|dc_motor|bo_motor|geared\s*motor|servo|sg90|mg996|motor|pump|thruster|pusher/.test(k)) {
    return { group: "drivetrain", layer: "electronics" };
  }
  if (/\bfc\b|flight_controller|\besc\b|esc_4in1|esc_single|arduino|esp32|pico|receiver|mcu|pcb|driver|l298|tb6612|board|imu|mpu|oled|lcd|buzzer|switch|toggle|rocker|buck|regulator|relay|led/.test(k)) {
    return { group: "electronics", layer: "electronics" };
  }
  if (part.role === "structure") return { group: "frame", layer: "mechanical" };
  if (part.role === "power") return { group: "power", layer: "electronics" };
  if (part.role === "sensor") return { group: "payload", layer: "electronics" };
  if (part.role === "controller" || part.role === "driver" || part.role === "actuator") {
    return { group: "electronics", layer: "electronics" };
  }
  return { group: "electronics", layer: "electronics" };
}

export function classifyFreeformShape(shape: FreeformShape): {
  group: AssemblyGroup;
  layer: AssemblyLayer;
} {
  const g = `${shape.group} ${shape.label} ${shape.materialRole}`.toLowerCase();
  if (/wheel|tire|rim|track|tread|sprocket|idler|road_wheel/.test(g)) return { group: "drivetrain", layer: "mechanical" };
  if (/turret|mantlet|cupola|smoke|barrel|muzzle|evacuator/.test(g)) return { group: "body", layer: "mechanical" };
  if (/skid|landing|gear|foot/.test(g)) return { group: "landing", layer: "mechanical" };
  if (/prop|rotor|blade|duct/.test(g)) return { group: "propulsion", layer: "mechanical" };
  if (/hull|glacis|fender|armor|era|skirt|shell|body|cabin|canopy|aero|wing|fin|spoiler|scoop|vent|bumper|nose|fuselage|tail|light/.test(g)) {
    return { group: "body", layer: "body" };
  }
  if (/finger|thumb|palm|wrist|link|arm|frame|chassis|base/.test(g)) {
    return { group: "frame", layer: "mechanical" };
  }
  return { group: "body", layer: "body" };
}

/**
 * Finds the nearest brushless motor ID in XZ plane for a given propeller.
 */
export function findNearestMotorId(
  propPart: SpecPart,
  motors: SpecPart[]
): string | undefined {
  if (motors.length === 0) return undefined;
  let bestId: string | undefined;
  let bestDist = Infinity;
  for (const m of motors) {
    const dx = propPart.position[0] - m.position[0];
    const dz = propPart.position[2] - m.position[2];
    const d = Math.hypot(dx, dz);
    if (d < bestDist) {
      bestDist = d;
      bestId = m.id;
    }
  }
  return bestId;
}

export function collectPartIdsForSpec(spec: DesignSpec): PartAssemblyMeta[] {
  const meta: PartAssemblyMeta[] = [];
  for (const p of spec.parts) {
    const cls = classifySpecPart(p);
    meta.push({
      id: p.id,
      label: p.label,
      shortLabel: shortenPartLabel(p.label),
      libraryKey: p.libraryKey,
      group: cls.group,
      layer: cls.layer,
      isFreeformShape: false,
      explode: { kind: "generic", axis: "y", direction: 1, order: 0, gap: 24 },
    });
  }
  for (const s of spec.shapes ?? []) {
    const cls = classifyFreeformShape(s);
    meta.push({
      id: s.id,
      label: s.label,
      shortLabel: shortenPartLabel(s.label),
      libraryKey: s.kind,
      group: cls.group,
      layer: cls.layer,
      isFreeformShape: true,
      explode: { kind: "lift", axis: "y", direction: 1, order: 1, gap: 45 },
    });
  }
  return meta;
}
