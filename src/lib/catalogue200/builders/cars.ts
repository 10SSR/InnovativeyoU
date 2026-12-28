import type { DesignSpec, SpecAnimation, SpecConnection, SpecPart } from "../../studio/spec-schema";
import { validateAndFixShapes, type FreeformShape } from "../../studio/spec-v2";
import type { CatalogueEntry } from "../types";

export function buildCatalogueCarSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const len = Number(p.lengthMm ?? entry.sizeMm[0]);
  const wid = Number(p.widthMm ?? entry.sizeMm[2]);
  const rh = Number(p.rideHeightMm ?? 12);
  const bodyH = Number(p.bodyHeightMm ?? 34);
  const cabinH = Number(p.cabinHeightMm ?? 26);
  const cabinLenR = Number(p.cabinLenRatio ?? 0.44);
  const cabinOffR = Number(p.cabinOffsetRatio ?? 0.0);
  const fDia = Number(p.frontWheelDia ?? 42);
  const rDia = Number(p.rearWheelDia ?? 46);
  const fW = Number(p.wheelWidthF ?? 16);
  const rW = Number(p.wheelWidthR ?? 20);
  const noseStyle = String(p.noseStyle ?? "wedge");
  const wingStyle = String(p.wingStyle ?? "none");
  const hasBed = Boolean(p.hasCargoBed);
  const hasFins = Boolean(p.hasTallFins);
  const isOpenWheel = Boolean(p.isOpenWheel);
  const hasRollCage = Boolean(p.hasRollCage);
  const isSixWheel = Number(p.wheelCount ?? 4) === 6;
  const wbHalf = len * 0.31;
  const trackF = wid / 2 + fW / 2 - 2;
  const trackR = wid / 2 + rW / 2 - 1;

  const wheelIds = ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"];
  const parts: SpecPart[] = [
    { id: "chassis", libraryKey: "chassis_plate", sku: null, label: "Main Chassis Floor", role: "structure", generic: true, size: [Math.round(len * 0.88), 5, Math.round(wid * 0.78)], position: [0, rh, 0], rotation: [0, 0, 0], notes: "" },
    { id: "wheel_fl", libraryKey: "wheel", sku: null, label: "Front-Left Wheel", role: "actuator", size: [fW, fDia, fDia], position: [wbHalf, fDia / 2, -trackF], rotation: [0, 90, 0], notes: "" },
    { id: "wheel_fr", libraryKey: "wheel", sku: null, label: "Front-Right Wheel", role: "actuator", size: [fW, fDia, fDia], position: [wbHalf, fDia / 2, trackF], rotation: [0, 90, 0], notes: "" },
    { id: "wheel_rl", libraryKey: "wheel", sku: null, label: "Rear-Left Wheel", role: "actuator", size: [rW, rDia, rDia], position: [-wbHalf, rDia / 2, -trackR], rotation: [0, 90, 0], notes: "" },
    { id: "wheel_rr", libraryKey: "wheel", sku: null, label: "Rear-Right Wheel", role: "actuator", size: [rW, rDia, rDia], position: [-wbHalf, rDia / 2, trackR], rotation: [0, 90, 0], notes: "" },
    { id: "motor", libraryKey: "n20_motor", sku: null, label: "Drive Motor", role: "actuator", size: [34, 14, 14], position: [-wbHalf * 0.55, rh + 10, 0], rotation: [0, 0, 0], notes: "" },
    { id: "driver", libraryKey: "l298n", sku: null, label: "L298N Motor Driver", role: "driver", size: [43, 24, 43], position: [-wbHalf * 0.2, rh + 15, 0], rotation: [0, 0, 0], notes: "" },
    { id: "power_switch", libraryKey: "toggle_switch", sku: null, label: "Power Switch", role: "power", generic: true, size: [14, 12, 10], position: [-wbHalf * 0.72, rh + 10, wid * 0.24], rotation: [0, 0, 0], notes: "" },
    { id: "mcu", libraryKey: entry.controller, sku: null, label: entry.controller === "esp32_devkit" ? "ESP32 Controller" : "Arduino Nano Controller", role: "controller", size: entry.controller === "esp32_devkit" ? [52, 12, 28] : [45, 10, 18], position: [wbHalf * 0.42, rh + 10, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [0, rh + 14, 0], rotation: [0, 0, 0], notes: "" },
  ];

  if (isSixWheel) {
    wheelIds.push("wheel_ml", "wheel_mr");
    parts.push(
      { id: "wheel_ml", libraryKey: "wheel", sku: null, label: "Mid-Left Wheel", role: "actuator", size: [rW, rDia, rDia], position: [0, rDia / 2, -trackR], rotation: [0, 90, 0], notes: "" },
      { id: "wheel_mr", libraryKey: "wheel", sku: null, label: "Mid-Right Wheel", role: "actuator", size: [rW, rDia, rDia], position: [0, rDia / 2, trackR], rotation: [0, 90, 0], notes: "" }
    );
  }

  const profile: Array<[number, number]> =
    noseStyle === "boxy"
      ? [[-0.5, -0.5], [0.48, -0.5], [0.5, -0.05], [0.46, 0.5], [-0.48, 0.5], [-0.5, 0.1]]
      : noseStyle === "longhood"
        ? [[-0.5, -0.5], [0.48, -0.5], [0.5, -0.15], [0.42, 0.35], [-0.36, 0.5], [-0.5, 0.25]]
        : noseStyle === "formula"
          ? [[-0.48, -0.5], [0.5, -0.5], [0.5, -0.25], [0.1, 0.38], [-0.42, 0.5]]
          : noseStyle === "extreme_wedge"
            ? [[-0.5, -0.5], [0.5, -0.5], [0.5, -0.32], [0.22, 0.42], [-0.38, 0.5], [-0.5, 0.1]]
            : [[-0.5, -0.5], [0.5, -0.5], [0.48, -0.18], [0.28, 0.45], [-0.38, 0.5], [-0.5, 0.18]];

  const shapes: FreeformShape[] = [
    {
      id: "body_shell",
      kind: "extrude",
      label: `${entry.displayName} Body`,
      group: "body",
      materialRole: "body",
      colorToken: entry.colorToken,
      position: [0, rh + bodyH / 2, 0],
      rotation: [0, 0, 0],
      size: [len, bodyH, wid],
      profile,
      depth: wid,
    },
    {
      id: "cabin_glass",
      kind: "extrude",
      label: "Cabin Greenhouse",
      group: "cabin",
      materialRole: "glass",
      colorToken: "glass",
      position: [len * cabinOffR, rh + bodyH + cabinH * 0.42, 0],
      rotation: [0, 0, 0],
      size: [len * cabinLenR, cabinH, wid * (isOpenWheel ? 0.44 : 0.72)],
      profile: noseStyle === "boxy"
        ? [[-0.48, -0.5], [0.46, -0.5], [0.36, 0.5], [-0.48, 0.5]]
        : [[-0.5, -0.5], [0.5, -0.5], [0.24, 0.5], [-0.38, 0.5]],
      depth: wid * (isOpenWheel ? 0.44 : 0.72),
    },
    {
      id: "front_splitter",
      kind: "box",
      label: "Front Lip Splitter",
      group: "aero",
      materialRole: "dark",
      colorToken: entry.accentToken,
      position: [len * 0.49, rh + 3, 0],
      rotation: [0, 0, 0],
      size: [14, 4, wid * (isOpenWheel ? 1.48 : 0.96)],
    },
    {
      id: "side_trim",
      kind: "box",
      label: "Side Character Blade",
      group: "style",
      materialRole: "accent",
      colorToken: entry.accentToken,
      position: [-len * 0.08, rh + bodyH * 0.55, wid * 0.51],
      rotation: [0, 0, 0],
      size: [len * 0.34, bodyH * 0.36, 5],
      mirrorX: true,
    },
  ];

  if (wingStyle === "gt" || wingStyle === "swan" || wingStyle === "tall") {
    const wy = wingStyle === "tall" ? 30 : wingStyle === "swan" ? 24 : 18;
    shapes.push(
      { id: "rear_wing", kind: "box", label: "Rear Aero Wing", group: "aero", materialRole: "accent", colorToken: entry.accentToken, position: [-len * 0.46, rh + bodyH + wy, 0], rotation: [0, 0, -7], size: [26, 4, wid * 0.98] },
      { id: "wing_pylon", kind: "box", label: "Wing Pylon", group: "aero", materialRole: "dark", colorToken: "dark", position: [-len * 0.44, rh + bodyH + wy / 2, wid * 0.24], rotation: [0, 0, 0], size: [12, wy, 4], mirrorX: true }
    );
  } else if (wingStyle === "ducktail") {
    shapes.push({ id: "ducktail", kind: "wedge", label: "Rear Ducktail Lip", group: "aero", materialRole: "body", colorToken: entry.colorToken, position: [-len * 0.46, rh + bodyH + 7, 0], rotation: [0, 180, 0], size: [22, 12, wid * 0.88] });
  }
  if (hasBed) {
    shapes.push(
      { id: "bed_wall", kind: "box", label: "Cargo Bed Wall", group: "cargo", materialRole: "body", colorToken: entry.colorToken, position: [-len * 0.28, rh + bodyH + 14, wid * 0.44], rotation: [0, 0, 0], size: [len * 0.4, 24, 7], mirrorX: true },
      { id: "tailgate", kind: "box", label: "Rear Tailgate", group: "cargo", materialRole: "body", colorToken: entry.colorToken, position: [-len * 0.48, rh + bodyH + 14, 0], rotation: [0, 0, 0], size: [7, 24, wid * 0.92] }
    );
  }
  if (hasFins) {
    shapes.push({
      id: "twin_fin",
      kind: "extrude",
      label: "Swept Twin Tail Fin",
      group: "style",
      materialRole: "body",
      colorToken: entry.colorToken,
      position: [-len * 0.36, rh + bodyH + 28, wid * 0.38],
      rotation: [0, 0, 0],
      size: [84, 58, 6],
      mirrorX: true,
      profile: [[-0.5, -0.5], [0.5, -0.5], [-0.1, 0.5], [-0.5, 0.3]],
      depth: 6,
    });
  }
  if (hasRollCage) {
    shapes.push({ id: "roll_cage", kind: "box", label: "Open Tube Roll Hoop", group: "cabin", materialRole: "metal", colorToken: "dark", position: [-len * 0.08, rh + bodyH + cabinH + 6, 0], rotation: [0, 0, 0], size: [len * 0.28, 5, wid * 0.66] });
  }

  const connections: SpecConnection[] = [
    { from: "battery", to: "power_switch", type: "wire", note: "Power feed" },
    { from: "power_switch", to: "driver", type: "wire", note: "Motor rail" },
    { from: "driver", to: "motor", type: "wire", note: "H-bridge drive" },
    { from: "mcu", to: "driver", type: "wire", note: "PWM + dir" },
  ];
  const animations: SpecAnimation[] = [
    { id: "spin_wheels", label: "Spin wheels", targets: wheelIds, kind: "rotate", axis: "z", speed: 2.8 },
  ];

  const fixed = validateAndFixShapes(shapes, { family: "car" });
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${entry.features.join(", ")}.`,
    units: "mm",
    family: "car",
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
