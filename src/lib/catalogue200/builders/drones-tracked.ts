import type { DesignSpec, SpecAnimation, SpecConnection, SpecPart } from "../../studio/spec-schema";
import { validateAndFixShapes, type FreeformShape } from "../../studio/spec-v2";
import type { CatalogueEntry } from "../types";

export function buildCatalogueDroneSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const rotors = Math.max(3, Math.min(8, Number(p.rotors ?? 4)));
  const span = Number(p.armSpanMm ?? 210);
  const propDia = Number(p.propDiaMm ?? 108);
  const ducted = Boolean(p.ducted);
  const stretched = Number(p.stretchRatio ?? 1);
  const hasGimbal = Boolean(p.hasGimbal);
  const hasSkids = Boolean(p.hasSkids);
  const hasPayload = Boolean(p.hasPayload);
  const isVtol = Boolean(p.isVtol);
  const armR = span / 2;

  const parts: SpecPart[] = [
    { id: "frame", libraryKey: "frame_x_quad", sku: null, label: `${entry.displayName} Frame`, role: "structure", generic: true, size: [Math.round(span * 0.6), 6, Math.round(span * 0.6)], position: [0, 32, 0], rotation: [0, 0, 0], notes: "" },
    { id: "esc", libraryKey: "esc_4in1", sku: null, label: "4-in-1 ESC Stack", role: "driver", size: [34, 6, 34], position: [0, 40, 0], rotation: [0, 0, 0], notes: "" },
    { id: "fc", libraryKey: "flight_controller_board", sku: null, label: "Flight Controller", role: "controller", size: [34, 7, 34], position: [0, 50, 0], rotation: [0, 0, 0], notes: "" },
    { id: "rx", libraryKey: "receiver", sku: null, label: "Radio Receiver", role: "controller", size: [18, 5, 12], position: [-22, 50, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "battery_lipo", sku: null, label: "LiPo Battery", role: "power", size: [Math.round(span * 0.36), 24, 34], position: [0, 14, 0], rotation: [0, 0, 0], notes: "" },
  ];

  const propIds: string[] = [];
  const shapes: FreeformShape[] = [];
  const connections: SpecConnection[] = [
    { from: "battery", to: "esc", type: "wire", note: "XT60" },
    { from: "esc", to: "fc", type: "wire", note: "Harness" },
    { from: "rx", to: "fc", type: "wire", note: "UART" },
  ];

  for (let i = 0; i < rotors; i++) {
    const angle = (i / rotors) * Math.PI * 2 + Math.PI / rotors;
    const mx = Math.round(Math.cos(angle) * armR * stretched);
    const mz = Math.round(Math.sin(angle) * armR);
    const spin = i % 2 === 0 ? "CW" : "CCW";
    const mid = `motor_${i + 1}`;
    const pid = `prop_${i + 1}`;
    propIds.push(pid);
    parts.push(
      { id: mid, libraryKey: "motor_brushless", sku: null, label: `Motor ${i + 1} (${spin})`, role: "actuator", size: [26, 20, 26], position: [mx, 44, mz], rotation: [0, 0, 0], notes: "" },
      { id: pid, libraryKey: "propeller", sku: null, label: `Prop ${i + 1} (${spin})`, role: "actuator", size: [propDia, 6, propDia], position: [mx, 58, mz], rotation: [0, 0, 0], notes: "" }
    );
    connections.push({ from: "esc", to: mid, type: "wire", note: "3-phase" }, { from: mid, to: pid, type: "bolt", note: "Prop nut" });
    if (ducted) {
      shapes.push({ id: `duct_${i + 1}`, kind: "torus", label: `Prop Duct ${i + 1}`, group: "protection", materialRole: "body", colorToken: entry.colorToken, position: [mx, 56, mz], rotation: [0, 0, 0], size: [propDia + 16, 12, propDia + 16] });
    }
  }

  if (hasGimbal) {
    shapes.push({ id: "gimbal_pod", kind: "sphere", label: "Camera Gimbal", group: "payload", materialRole: "dark", colorToken: "carbon", position: [span * 0.24, 24, 0], rotation: [0, 0, 0], size: [28, 24, 28] });
  }
  if (hasSkids) {
    shapes.push({ id: "skid_bar", kind: "cylinder", label: "Landing Skid", group: "landing", materialRole: "dark", colorToken: "carbon", position: [0, 5, span * 0.24], rotation: [0, 0, 90], size: [7, span * 0.56, 7], mirrorX: true });
  }
  if (hasPayload) {
    shapes.push({ id: "payload_bay", kind: "box", label: "Mission Payload Bay", group: "payload", materialRole: "body", colorToken: entry.accentToken, position: [0, 22, 0], rotation: [0, 0, 0], size: [64, 24, 52] });
  }
  if (isVtol) {
    shapes.push({ id: "vtol_wing", kind: "box", label: "Tailsitter Lifting Wing", group: "aero", materialRole: "body", colorToken: entry.colorToken, position: [0, 36, 0], rotation: [0, 0, 0], size: [86, 6, span * 1.45] });
  }

  const fixed = validateAndFixShapes(shapes, { family: "drone" });
  const animations: SpecAnimation[] = [{ id: "spin_props", label: "Spin props", targets: propIds, kind: "rotate", axis: "y", speed: 8 }];
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${rotors}-rotor multirotor (${entry.features.join(", ")}).`,
    units: "mm",
    family: "drone",
    variant: entry.id,
    styleKeywords: entry.features,
    assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
    openQuestions: [],
    parts,
    connections,
    animations,
    shapes: fixed.shapes,
  };
}

export function buildCatalogueTrackedSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const hullLen = Number(p.hullLen ?? 240);
  const hullWid = Number(p.hullWid ?? 128);
  const hullH = Number(p.hullH ?? 34);
  const roadWheelCount = Number(p.roadWheelCount ?? 5);
  const roadWheelDia = Number(p.roadWheelDia ?? 28);
  const hasTurret = Boolean(p.hasTurret);
  const hasDozer = Boolean(p.hasDozer);
  const hasArm = Boolean(p.hasArm);
  const hasSensor = Boolean(p.hasSensor);
  const barrelLen = Number(p.barrelLen ?? 120);
  const turretDia = Number(p.turretDia ?? 86);
  const trackZ = hullWid / 2 + 16;
  const hullBaseY = roadWheelDia + 2;
  const deckTopY = hullBaseY + hullH;

  const parts: SpecPart[] = [
    { id: "chassis", libraryKey: "chassis_plate", sku: null, label: "Hull Floor Plate", role: "structure", generic: true, size: [Math.round(hullLen * 0.8), 5, Math.round(hullWid * 0.8)], position: [0, hullBaseY + 3, 0], rotation: [0, 0, 0], notes: "" },
    { id: "motor_l", libraryKey: "n20_motor", sku: null, label: "Left Track Motor", role: "actuator", size: [34, 14, 14], position: [-hullLen * 0.25, hullBaseY + 12, -hullWid * 0.3], rotation: [0, 90, 0], notes: "" },
    { id: "motor_r", libraryKey: "n20_motor", sku: null, label: "Right Track Motor", role: "actuator", size: [34, 14, 14], position: [-hullLen * 0.25, hullBaseY + 12, hullWid * 0.3], rotation: [0, 90, 0], notes: "" },
    { id: "driver", libraryKey: "l298n", sku: null, label: "L298N Track Driver", role: "driver", size: [43, 24, 43], position: [-hullLen * 0.12, hullBaseY + 16, 0], rotation: [0, 0, 0], notes: "" },
    { id: "power_switch", libraryKey: "toggle_switch", sku: null, label: "Power Switch", role: "power", generic: true, size: [14, 12, 10], position: [-hullLen * 0.3, hullBaseY + 12, hullWid * 0.22], rotation: [0, 0, 0], notes: "" },
    { id: "mcu", libraryKey: entry.controller, sku: null, label: entry.controller === "esp32_devkit" ? "ESP32 Controller" : "Arduino Uno Controller", role: "controller", size: [52, 12, 28], position: [hullLen * 0.16, hullBaseY + 12, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [0, hullBaseY + 15, 0], rotation: [0, 0, 0], notes: "" },
  ];
  if (hasTurret) parts.push({ id: "turret_servo", libraryKey: "sg90_servo", sku: null, label: "Turret Servo", role: "actuator", size: [24, 24, 12], position: [0, deckTopY - 8, 0], rotation: [0, 0, 0], notes: "" });
  if (hasSensor) parts.push({ id: "sensor", libraryKey: "hc_sr04", sku: null, label: "Ultrasonic Sensor", role: "sensor", size: [45, 20, 15], position: [hullLen * 0.45, deckTopY - 6, 0], rotation: [0, 90, 0], notes: "" });

  const shapes: FreeformShape[] = [
    { id: "hull_main", kind: "extrude", label: "Sloped Armored Hull", group: "hull", materialRole: "body", colorToken: entry.colorToken, position: [0, hullBaseY + hullH / 2, 0], rotation: [0, 0, 0], size: [hullLen, hullH, hullWid], profile: [[-0.48, -0.5], [0.35, -0.5], [0.5, -0.14], [0.32, 0.5], [-0.48, 0.5]], depth: hullWid },
    { id: "track_top", kind: "box", label: "Track Upper Run", group: "drive", materialRole: "rubber", colorToken: "rubber", position: [0, roadWheelDia + 5, trackZ], rotation: [0, 0, 0], size: [hullLen * 0.84, 5, 26], mirrorX: true },
    { id: "track_bottom", kind: "box", label: "Track Lower Run", group: "drive", materialRole: "rubber", colorToken: "rubber", position: [0, 2.5, trackZ], rotation: [0, 0, 0], size: [hullLen * 0.84, 5, 26], mirrorX: true },
    { id: "drive_sprocket", kind: "cylinder", label: "Drive Sprocket", group: "drive", materialRole: "metal", colorToken: "dark", position: [-hullLen * 0.42, roadWheelDia / 2 + 9, trackZ], rotation: [90, 0, 0], size: [roadWheelDia + 2, 22, roadWheelDia + 2], mirrorX: true },
    { id: "idler_wheel", kind: "cylinder", label: "Front Idler", group: "drive", materialRole: "metal", colorToken: "dark", position: [hullLen * 0.42, roadWheelDia / 2 + 9, trackZ], rotation: [90, 0, 0], size: [roadWheelDia, 22, roadWheelDia], mirrorX: true },
  ];
  for (let i = 0; i < roadWheelCount; i++) {
    const t = roadWheelCount === 1 ? 0 : i / (roadWheelCount - 1) - 0.5;
    shapes.push({ id: `road_wheel_${i + 1}`, kind: "cylinder", label: `Road Wheel ${i + 1}`, group: "drive", materialRole: "metal", colorToken: entry.colorToken, position: [t * (hullLen * 0.72), roadWheelDia / 2 + 4, trackZ], rotation: [90, 0, 0], size: [roadWheelDia, 20, roadWheelDia], mirrorX: true });
  }
  if (hasTurret) {
    shapes.push(
      { id: "turret_shell", kind: "cylinder", label: "Armored Turret", group: "turret", materialRole: "body", colorToken: entry.colorToken, position: [-4, deckTopY + 15, 0], rotation: [0, 0, 0], size: [turretDia, 30, turretDia * 0.94] },
      { id: "gun_barrel", kind: "cylinder", label: "Main Barrel", group: "barrel", materialRole: "metal", colorToken: "dark", position: [turretDia * 0.48 + barrelLen / 2, deckTopY + 16, 0], rotation: [0, 0, 90], size: [10, barrelLen, 10] },
      { id: "muzzle_brake", kind: "box", label: "Muzzle Brake", group: "barrel", materialRole: "dark", colorToken: "dark", position: [turretDia * 0.48 + barrelLen + 5, deckTopY + 16, 0], rotation: [0, 0, 0], size: [12, 14, 16] }
    );
  }
  if (hasDozer) {
    shapes.push({ id: "dozer_blade", kind: "box", label: "Front Dozer Blade", group: "hull", materialRole: "metal", colorToken: entry.accentToken, position: [hullLen * 0.54, 24, 0], rotation: [0, 0, 18], size: [10, 44, hullWid + 48] });
  }
  if (hasArm) {
    shapes.push({ id: "eod_arm", kind: "box", label: "Utility Manipulator Arm", group: "turret", materialRole: "metal", colorToken: entry.accentToken, position: [20, deckTopY + 42, 0], rotation: [0, 0, 32], size: [16, 92, 14] });
  }

  const fixed = validateAndFixShapes(shapes, { family: "tank" });
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${entry.features.join(", ")}.`,
    units: "mm",
    family: "tank",
    variant: entry.id,
    styleKeywords: entry.features,
    assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
    openQuestions: [],
    parts,
    connections: [
      { from: "battery", to: "power_switch", type: "wire", note: "" },
      { from: "power_switch", to: "driver", type: "wire", note: "" },
      { from: "driver", to: "motor_l", type: "wire", note: "" },
      { from: "driver", to: "motor_r", type: "wire", note: "" },
    ],
    animations: hasTurret ? [{ id: "turret_yaw", label: "Scan turret", targets: ["turret_servo"], kind: "oscillate", axis: "y", speed: 0.6 }] : [],
    shapes: fixed.shapes,
  };
}
