import type { DesignSpec, SpecPart } from "../../studio/spec-schema";
import { validateAndFixShapes, type FreeformShape } from "../../studio/spec-v2";
import type { CatalogueEntry } from "../types";

export function buildCatalogueRoverSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const len = Number(p.lengthMm ?? 190);
  const wid = Number(p.widthMm ?? 120);
  const wheels = Number(p.wheelCount ?? 4);
  const wDia = Number(p.wheelDia ?? 58);
  const hasSensor = Boolean(p.hasSensor ?? true);
  const isTwoWheel = wheels === 2;

  const parts: SpecPart[] = [
    { id: "chassis", libraryKey: "chassis_plate", sku: null, label: "Rover Chassis Deck", role: "structure", generic: true, size: [len, 5, wid], position: [0, isTwoWheel ? 36 : 28, 0], rotation: [0, 0, 0], notes: "" },
    { id: "motor_l", libraryKey: "n20_motor", sku: null, label: "Left Drive Motor", role: "actuator", size: [34, 14, 14], position: [-18, isTwoWheel ? 30 : 22, -wid * 0.35], rotation: [0, 0, 0], notes: "" },
    { id: "motor_r", libraryKey: "n20_motor", sku: null, label: "Right Drive Motor", role: "actuator", size: [34, 14, 14], position: [-18, isTwoWheel ? 30 : 22, wid * 0.35], rotation: [0, 0, 0], notes: "" },
    { id: "driver", libraryKey: "l298n", sku: null, label: "L298N Motor Driver", role: "driver", size: [43, 24, 43], position: [-28, isTwoWheel ? 48 : 42, 0], rotation: [0, 0, 0], notes: "" },
    { id: "power_switch", libraryKey: "toggle_switch", sku: null, label: "Power Switch", role: "power", generic: true, size: [14, 12, 10], position: [-len * 0.38, isTwoWheel ? 44 : 38, wid * 0.32], rotation: [0, 0, 0], notes: "" },
    { id: "mcu", libraryKey: entry.controller, sku: null, label: entry.controller === "esp32_devkit" ? "ESP32 Controller" : "Arduino Uno", role: "controller", size: [52, 12, 28], position: [24, isTwoWheel ? 46 : 38, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [0, isTwoWheel ? 56 : 42, 0], rotation: [0, 0, 0], notes: "" },
  ];
  if (hasSensor) {
    parts.push({ id: "sensor", libraryKey: "hc_sr04", sku: null, label: "Front Range Sensor", role: "sensor", size: [45, 20, 15], position: [len * 0.48, isTwoWheel ? 56 : 44, 0], rotation: [0, 90, 0], notes: "" });
  }
  const xPos = wheels === 6 ? [len * 0.34, 0, -len * 0.34] : isTwoWheel ? [0] : [len * 0.32, -len * 0.32];
  xPos.forEach((wx, xi) => {
    [-1, 1].forEach((side) => {
      parts.push({ id: `wheel_${xi}_${side < 0 ? "l" : "r"}`, libraryKey: "wheel", sku: null, label: `Wheel ${xi + 1}${side < 0 ? "L" : "R"}`, role: "actuator", size: [22, wDia, wDia], position: [wx, wDia / 2, side * (wid / 2 + 12)], rotation: [0, 90, 0], notes: "" });
    });
  });

  const shapes: FreeformShape[] = [
    { id: "deck_top", kind: "box", label: `${entry.displayName} Deck`, group: "body", materialRole: "body", colorToken: entry.colorToken, position: [0, isTwoWheel ? 74 : 58, 0], rotation: [0, 0, 0], size: [isTwoWheel ? 68 : len * 0.88, isTwoWheel ? 68 : 6, wid * 0.9] },
  ];
  if (Boolean(p.hasTower)) {
    shapes.push({ id: "sensor_tower", kind: "cylinder", label: "Sensor Turret", group: "sensor", materialRole: "accent", colorToken: entry.accentToken, position: [12, 84, 0], rotation: [0, 0, 0], size: [34, 42, 34] });
  }
  if (Boolean(p.hasScoop)) {
    shapes.push({ id: "plow", kind: "box", label: "Front Wedge Ramp", group: "body", materialRole: "accent", colorToken: entry.accentToken, position: [len * 0.54, 18, 0], rotation: [0, 0, 32], size: [8, 32, wid + 18] });
  }

  const fixed = validateAndFixShapes(shapes, { family: "car" });
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${entry.features.join(", ")}.`,
    units: "mm",
    family: "tank_rover",
    variant: entry.id,
    styleKeywords: entry.features,
    assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
    openQuestions: [],
    parts,
    connections: [{ from: "battery", to: "power_switch", type: "wire", note: "" }, { from: "power_switch", to: "driver", type: "wire", note: "" }],
    animations: [],
    shapes: fixed.shapes,
  };
}

export function buildCatalogueAircraftSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const isRocket = Boolean(p.isRocket);
  const isCanSat = Boolean(p.isCanSat);
  if (isRocket || isCanSat) {
    const h = Number(p.lengthMm ?? (isCanSat ? 115 : 340));
    const dia = Number(p.fuselageDia ?? (isCanSat ? 66 : 52));
    return {
      specVersion: 1,
      title: entry.displayName,
      summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${entry.features.join(", ")}.`,
      units: "mm",
      family: "rocket",
      variant: entry.id,
      styleKeywords: entry.features,
      assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
      openQuestions: [],
      parts: [
        { id: "mcu", libraryKey: entry.controller, sku: null, label: "Flight Computer", role: "controller", size: [32, 8, 28], position: [0, h * 0.55, 0], rotation: [0, 0, 0], notes: "" },
        { id: "imu", libraryKey: "mpu6050", sku: null, label: "IMU Sensor", role: "sensor", size: [21, 5, 16], position: [0, h * 0.65, 0], rotation: [0, 0, 0], notes: "" },
        { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery", role: "power", size: [44, 18, 20], position: [0, h * 0.35, 0], rotation: [0, 0, 0], notes: "" },
        { id: "power_switch", libraryKey: "toggle_switch", sku: null, label: "Arm Switch", role: "power", generic: true, size: [12, 10, 10], position: [dia * 0.35, h * 0.4, 0], rotation: [0, 0, 0], notes: "" },
      ],
      connections: [{ from: "battery", to: "power_switch", type: "wire", note: "" }],
      animations: [],
      shapes: [
        { id: "tube", kind: "cylinder", label: isCanSat ? "CanSat Enclosure" : "Airframe Tube", group: "airframe", materialRole: "body", colorToken: entry.colorToken, position: [0, h / 2, 0], rotation: [0, 0, 0], size: [dia, h, dia] },
        ...(!isCanSat ? [{ id: "nose", kind: "cone" as const, label: "Nose Cone", group: "airframe", materialRole: "accent" as const, colorToken: entry.accentToken, position: [0, h + 38, 0] as [number, number, number], rotation: [0, 0, 0] as [number, number, number], size: [dia, 76, dia] as [number, number, number] }] : []),
      ],
    };
  }

  const wingspan = Number(p.wingspanMm ?? 480);
  const fuseLen = Number(p.lengthMm ?? 330);
  const wingY = Number(p.wingY ?? 84);
  const isTwin = Boolean(p.isTwinMotor);
  const shapes: FreeformShape[] = [
    { id: "fuselage", kind: "cylinder", label: "Fuselage Tube", group: "fuselage", materialRole: "body", colorToken: entry.colorToken, position: [0, 68, 0], rotation: [0, 0, 90], size: [48, fuseLen, 48] },
    { id: "main_wing", kind: "box", label: "Main Wing", group: "wing", materialRole: "body", colorToken: entry.accentToken, position: [8, wingY, 0], rotation: [0, 0, 0], size: [Number(p.chordMm ?? 78), 8, wingspan] },
    { id: "h_tail", kind: "box", label: "Tailplane", group: "tail", materialRole: "body", colorToken: entry.accentToken, position: [-fuseLen * 0.44, 78, 0], rotation: [0, 0, 0], size: [38, 5, wingspan * 0.34] },
    { id: "v_tail", kind: "box", label: "Vertical Fin", group: "tail", materialRole: "accent", colorToken: entry.accentToken, position: [-fuseLen * 0.44, 108, 0], rotation: [0, 0, 0], size: [46, 56, 6] },
  ];
  if (Boolean(p.isBiplane)) {
    shapes.push({ id: "lower_wing", kind: "box", label: "Lower Biplane Wing", group: "wing", materialRole: "body", colorToken: entry.accentToken, position: [8, wingY - 38, 0], rotation: [0, 0, 0], size: [66, 7, wingspan * 0.88] });
  }
  const fixed = validateAndFixShapes(shapes, { family: "aircraft" });
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${entry.features.join(", ")}.`,
    units: "mm",
    family: "aircraft",
    variant: entry.id,
    styleKeywords: entry.features,
    assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
    openQuestions: [],
    parts: [
      { id: "fc", libraryKey: "flight_controller_board", sku: null, label: "Avionics FC", role: "controller", size: [34, 8, 34], position: [12, 68, 0], rotation: [0, 0, 0], notes: "" },
      { id: "esc", libraryKey: "esc_single", sku: null, label: "Brushless ESC", role: "driver", size: [34, 8, 18], position: [68, 68, 0], rotation: [0, 0, 0], notes: "" },
      { id: "battery", libraryKey: "battery_lipo", sku: null, label: "LiPo Battery", role: "power", size: [78, 24, 34], position: [44, 62, 0], rotation: [0, 0, 0], notes: "" },
      { id: "motor_1", libraryKey: "motor_brushless", sku: null, label: "Motor 1", role: "actuator", size: [26, 26, 26], position: isTwin ? [36, wingY - 12, -88] : [fuseLen * 0.5, 68, 0], rotation: [0, 0, 90], notes: "" },
      { id: "prop_1", libraryKey: "propeller", sku: null, label: "Prop 1", role: "actuator", size: [110, 8, 110], position: isTwin ? [54, wingY - 12, -88] : [fuseLen * 0.56, 68, 0], rotation: [0, 0, 90], notes: "" },
    ],
    connections: [{ from: "battery", to: "esc", type: "wire", note: "" }, { from: "esc", to: "motor_1", type: "wire", note: "" }],
    animations: [{ id: "spin_prop", label: "Spin prop", targets: ["prop_1"], kind: "rotate", axis: "x", speed: 6 }],
    shapes: fixed.shapes,
  };
}

export function buildCatalogueMarineSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const len = Number(p.lengthMm ?? 280);
  const wid = Number(p.widthMm ?? 130);
  const isSub = Boolean(p.isSub);
  const shapes: FreeformShape[] = isSub
    ? [
        { id: "hull", kind: "capsule", label: "Submersible Hull", group: "hull", materialRole: "body", colorToken: entry.colorToken, position: [0, 42, 0], rotation: [0, 0, 90], size: [wid * 0.58, len, wid * 0.58] },
        { id: "tower", kind: "box", label: "Conning Tower", group: "cabin", materialRole: "accent", colorToken: entry.accentToken, position: [12, 82, 0], rotation: [0, 0, 0], size: [64, 34, 28] },
      ]
    : [
        { id: "hull", kind: "box", label: "Marine Hull", group: "hull", materialRole: "body", colorToken: entry.colorToken, position: [0, 16, 0], rotation: [0, 0, 0], size: [len, 28, wid] },
        { id: "cabin", kind: "box", label: "Deck Cabin", group: "cabin", materialRole: "accent", colorToken: entry.accentToken, position: [len * 0.12, 46, 0], rotation: [0, 0, 0], size: [len * 0.34, 34, wid * 0.56] },
      ];
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${entry.features.join(", ")}.`,
    units: "mm",
    family: "boat",
    variant: entry.id,
    styleKeywords: entry.features,
    assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
    openQuestions: [],
    parts: [
      { id: "mcu", libraryKey: entry.controller, sku: null, label: "Receiver / Controller", role: "controller", size: [48, 12, 26], position: [24, 34, 0], rotation: [0, 0, 0], notes: "" },
      { id: "esc", libraryKey: "esc_single", sku: null, label: "Marine ESC", role: "driver", size: [34, 8, 18], position: [-18, 32, 0], rotation: [0, 0, 0], notes: "" },
      { id: "battery", libraryKey: "battery_lipo", sku: null, label: "LiPo Battery", role: "power", size: [76, 24, 34], position: [-20, 30, 0], rotation: [0, 0, 0], notes: "" },
      { id: "motor_1", libraryKey: "motor_brushless", sku: null, label: "Thruster Motor", role: "actuator", size: [26, 26, 26], position: [-len * 0.45, isSub ? 42 : 48, 0], rotation: [0, 0, 90], notes: "" },
    ],
    connections: [{ from: "battery", to: "esc", type: "wire", note: "" }, { from: "esc", to: "motor_1", type: "wire", note: "" }],
    animations: [],
    shapes,
  };
}

export function buildCatalogueDeviceSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const w = Number(p.boxW ?? 110);
  const h = Number(p.boxH ?? 70);
  const d = Number(p.boxD ?? 80);
  const hasServo = Boolean(p.hasServo);
  const parts: SpecPart[] = [
    { id: "mcu", libraryKey: entry.controller, sku: null, label: entry.controller === "esp32_devkit" ? "ESP32 DevKit" : "Arduino Uno", role: "controller", size: [52, 12, 28], position: [0, 14, 0], rotation: [0, 0, 0], notes: "" },
    { id: "sensor", libraryKey: "hc_sr04", sku: null, label: String(p.sensorLabel ?? "Primary Sensor"), role: "sensor", size: [40, 18, 14], position: [w * 0.35, h * 0.6, 0], rotation: [0, 90, 0], notes: "" },
    { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [-10, 18, -14], rotation: [0, 0, 0], notes: "" },
    { id: "power_switch", libraryKey: "toggle_switch", sku: null, label: "Power Switch", role: "power", generic: true, size: [14, 12, 10], position: [-w * 0.36, 22, d * 0.34], rotation: [0, 0, 0], notes: "" },
  ];
  if (hasServo) {
    parts.push({ id: "servo_1", libraryKey: "sg90_servo", sku: null, label: "Actuator Servo", role: "actuator", size: [26, 22, 11], position: [0, h + 10, 0], rotation: [0, 0, 0], notes: "" });
  }
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${entry.features.join(", ")}.`,
    units: "mm",
    family: "freeform",
    variant: entry.id,
    styleKeywords: entry.features,
    assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
    openQuestions: [],
    parts,
    connections: [{ from: "battery", to: "power_switch", type: "wire", note: "" }, { from: "power_switch", to: "mcu", type: "wire", note: "" }],
    animations: [],
    shapes: [
      { id: "enclosure", kind: "box", label: `${entry.displayName} Housing`, group: "body", materialRole: "body", colorToken: entry.colorToken, position: [0, h / 2, 0], rotation: [0, 0, 0], size: [w, h, d] },
      { id: "accent_cap", kind: "box", label: "Top Bezel", group: "body", materialRole: "accent", colorToken: entry.accentToken, position: [0, h + 4, 0], rotation: [0, 0, 0], size: [w * 0.92, 8, d * 0.92] },
    ],
  };
}
