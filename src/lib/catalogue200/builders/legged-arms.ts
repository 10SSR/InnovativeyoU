import type { DesignSpec, SpecPart } from "../../studio/spec-schema";
import { validateAndFixShapes, type FreeformShape } from "../../studio/spec-v2";
import type { CatalogueEntry } from "../types";

export function buildCatalogueLeggedSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const legCount = Number(p.legCount ?? 4);
  const bodyLen = Number(p.bodyLen ?? 170);
  const bodyWid = Number(p.bodyWid ?? 90);
  const bodyY = Number(p.bodyY ?? 76);
  const legLen = Number(p.legLen ?? 64);
  const isBiped = legCount === 2;

  const parts: SpecPart[] = [
    { id: "mcu", libraryKey: entry.controller, sku: null, label: entry.controller === "esp32_devkit" ? "ESP32 Controller" : "Arduino Nano", role: "controller", size: [52, 12, 28], position: [0, bodyY + 14, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [0, bodyY - 2, 0], rotation: [0, 0, 0], notes: "" },
    { id: "power_switch", libraryKey: "toggle_switch", sku: null, label: "Power Switch", role: "power", generic: true, size: [14, 12, 10], position: [-bodyLen * 0.25, bodyY + 12, bodyWid * 0.28], rotation: [0, 0, 0], notes: "" },
  ];
  const shapes: FreeformShape[] = [
    { id: "body_shell", kind: "box", label: `${entry.displayName} Body`, group: "body", materialRole: "body", colorToken: entry.colorToken, position: [0, bodyY, 0], rotation: [0, 0, 0], size: [bodyLen, Number(p.bodyH ?? 34), bodyWid] },
  ];
  if (Boolean(p.hasHead)) {
    shapes.push({ id: "head_unit", kind: "box", label: "Sensor Head", group: "head", materialRole: "accent", colorToken: entry.accentToken, position: [isBiped ? 0 : bodyLen * 0.52, isBiped ? bodyY + 38 : bodyY + 12, 0], rotation: [0, 0, 0], size: [34, 28, 36] });
  }
  if (Boolean(p.hasTail)) {
    shapes.push({ id: "tail_boom", kind: "capsule", label: "Tail Segment", group: "style", materialRole: "accent", colorToken: entry.accentToken, position: [-bodyLen * 0.65, bodyY + 26, 0], rotation: [0, 0, -45], size: [14, 68, 14] });
  }

  for (let i = 0; i < legCount; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const rows = Math.max(1, Math.ceil(legCount / 2));
    const lx = isBiped ? 0 : ((rows === 1 ? 0 : row / (rows - 1) - 0.5) * bodyLen * 0.78);
    const lz = side * (bodyWid / 2 + (legCount >= 6 ? 24 : 12));
    shapes.push(
      { id: `leg_${i + 1}_upper`, kind: "capsule", label: `Leg ${i + 1} Upper`, group: "leg", materialRole: "body", colorToken: entry.colorToken, position: [lx, bodyY - legLen * 0.35, lz], rotation: [0, 0, 0], size: [14, legLen * 0.65, 14] },
      { id: `leg_${i + 1}_lower`, kind: "capsule", label: `Leg ${i + 1} Lower`, group: "leg", materialRole: "metal", colorToken: "dark", position: [lx, Math.max(12, bodyY - legLen * 0.8), lz + side * 6], rotation: [0, 0, 0], size: [11, legLen * 0.6, 11] }
    );
    parts.push({ id: `servo_${i + 1}`, libraryKey: "sg90_servo", sku: null, label: `Leg ${i + 1} Servo`, role: "actuator", size: [24, 22, 11], position: [lx, bodyY, side * (bodyWid / 2 - 4)], rotation: [0, 0, 0], notes: "" });
  }

  const fixed = validateAndFixShapes(shapes, { family: isBiped ? "humanoid" : legCount === 6 ? "hexapod" : "quadruped" });
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${legCount}-legged robot (${entry.features.join(", ")}).`,
    units: "mm",
    family: isBiped ? "humanoid" : legCount === 6 ? "hexapod" : "quadruped",
    variant: entry.id,
    styleKeywords: entry.features,
    assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
    openQuestions: [],
    parts,
    connections: [{ from: "battery", to: "power_switch", type: "wire", note: "" }, { from: "power_switch", to: "mcu", type: "wire", note: "" }],
    animations: [],
    shapes: fixed.shapes,
  };
}

export function buildCatalogueArmHandSpec(entry: CatalogueEntry): DesignSpec {
  const p = entry.params;
  const isHand = Boolean(p.isHand);
  const dof = Number(p.dof ?? 4);
  const reach = Number(p.reachMm ?? 120);
  const shapes: FreeformShape[] = [];
  const parts: SpecPart[] = [];

  if (isHand) {
    const fingers = Number(p.fingers ?? 5);
    shapes.push(
      { id: "forearm", kind: "box", label: "Forearm Servo Bay", group: "forearm", materialRole: "body", colorToken: entry.colorToken, position: [-100, 32, 0], rotation: [0, 0, 0], size: [116, 40, 74] },
      { id: "palm", kind: "box", label: "Sculpted Palm", group: "palm", materialRole: "body", colorToken: entry.colorToken, position: [14, 30, 0], rotation: [0, 0, 0], size: [80, 24, 82] }
    );
    for (let f = 0; f < fingers; f++) {
      const z = ((f - (fingers - 1) / 2) * 18);
      shapes.push(
        { id: `f_${f + 1}_prox`, kind: "capsule", label: `Finger ${f + 1} Proximal`, group: `finger_${f + 1}`, materialRole: "body", colorToken: entry.accentToken, position: [72, 30, z], rotation: [0, 0, 90], size: [13, 38, 13] },
        { id: `f_${f + 1}_dist`, kind: "capsule", label: `Finger ${f + 1} Tip`, group: `finger_${f + 1}`, materialRole: "rubber", colorToken: "dark", position: [108, 28, z], rotation: [0, 0, 98], size: [11, 28, 11] }
      );
      parts.push({ id: `servo_${f + 1}`, libraryKey: "sg90_servo", sku: null, label: `Finger ${f + 1} Servo`, role: "actuator", size: [24, 22, 11], position: [-100 + (f % 2) * 28, 34, z], rotation: [0, 0, 0], notes: "" });
    }
    parts.push(
      { id: "mcu", libraryKey: entry.controller, sku: null, label: "Arduino Nano", role: "controller", size: [45, 10, 18], position: [-130, 52, 0], rotation: [0, 0, 0], notes: "" },
      { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [-110, 16, 0], rotation: [0, 0, 0], notes: "" },
      { id: "power_switch", libraryKey: "toggle_switch", sku: null, label: "Power Switch", role: "power", generic: true, size: [14, 12, 10], position: [-148, 24, 22], rotation: [0, 0, 0], notes: "" }
    );
  } else {
    parts.push(
      { id: "base", libraryKey: "cylinder", sku: null, label: "Arm Base", role: "structure", generic: true, size: [Number(p.baseDia ?? 100), 18, Number(p.baseDia ?? 100)], position: [0, 9, 0], rotation: [0, 0, 0], notes: "" },
      { id: "mcu", libraryKey: entry.controller, sku: null, label: "Controller Board", role: "controller", size: [52, 12, 28], position: [-88, 10, 0], rotation: [0, 0, 0], notes: "" },
      { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [-88, 12, 40], rotation: [0, 0, 0], notes: "" },
      { id: "power_switch", libraryKey: "toggle_switch", sku: null, label: "Power Switch", role: "power", generic: true, size: [14, 12, 10], position: [-122, 12, 20], rotation: [0, 0, 0], notes: "" }
    );
    for (let j = 0; j < Math.min(6, dof); j++) {
      parts.push({ id: `servo_${j + 1}`, libraryKey: "sg90_servo", sku: null, label: `Joint ${j + 1} Servo`, role: "actuator", size: [26, 22, 11], position: [j * 18, 28 + j * 22, 0], rotation: [0, 0, 0], notes: "" });
    }
    shapes.push(
      { id: "link1", kind: "box", label: "Lower Arm Link", group: "arm", materialRole: "body", colorToken: entry.colorToken, position: [0, 22 + reach * 0.4, 0], rotation: [0, 0, 0], size: [20, reach * 0.8, 20] },
      { id: "link2", kind: "box", label: "Upper Arm Link", group: "arm", materialRole: "accent", colorToken: entry.accentToken, position: [reach * 0.35, 22 + reach * 0.8, 0], rotation: [0, 0, 0], size: [reach * 0.72, 18, 18] }
    );
  }

  const fixed = validateAndFixShapes(shapes, { family: isHand ? "hand" : "robot_arm" });
  return {
    specVersion: 1,
    title: entry.displayName,
    summary: `${entry.displayName} — Original concept. Not affiliated with any brand. ${entry.features.join(", ")}.`,
    units: "mm",
    family: isHand ? "hand" : "robot_arm",
    variant: entry.id,
    styleKeywords: entry.features,
    assumptions: ["Original concept. Not affiliated with any brand.", "Concept model. Sizes are approximate."],
    openQuestions: [],
    parts,
    connections: [{ from: "battery", to: "power_switch", type: "wire", note: "" }, { from: "power_switch", to: "mcu", type: "wire", note: "" }],
    animations: [],
    shapes: fixed.shapes,
  };
}
