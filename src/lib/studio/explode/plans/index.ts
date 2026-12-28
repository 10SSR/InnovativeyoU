import type { DesignSpec } from "../../spec-schema";
import { classifyFreeformShape, classifySpecPart, shortenPartLabel } from "../metadata";
import type { ExplodeRule, PartAssemblyMeta } from "../types";
import { buildDroneRule, isDroneSpec } from "./drone";
import { buildCarRule } from "./car";
import { buildTankRule } from "./tank";
import { buildAircraftRule } from "./aircraft";
import { buildArmRule, buildHandRule, buildHexapodRule } from "./robotics";

function detectFamily(spec: DesignSpec): string {
  const raw = (spec.family ?? "").toLowerCase();
  if (raw && raw !== "freeform") return raw;
  const corpus = `${spec.title} ${spec.summary} ${spec.variant ?? ""}`.toLowerCase();
  if (isDroneSpec(spec)) return "drone";
  if (/\btank\b|panzer|mbt|turret/.test(corpus)) return "tank";
  if (/car|batmobile|r8|coupe|truck|rover|f1|buggy/.test(corpus)) return "car";
  if (/hexapod/.test(corpus)) return "hexapod";
  if (/bionic|hand|finger|prosthetic/.test(corpus)) return "hand";
  if (/arm|manipulator|dof/.test(corpus)) return "robot_arm";
  if (/plane|aero|aircraft|glider|jet/.test(corpus)) return "aircraft";
  return "generic";
}

function computeAssemblyScale(spec: DesignSpec): number {
  let minX = Infinity, maxX = -Infinity;
  let minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  const visit = (pos: [number, number, number], size: [number, number, number]) => {
    minX = Math.min(minX, pos[0] - size[0] / 2);
    maxX = Math.max(maxX, pos[0] + size[0] / 2);
    minY = Math.min(minY, pos[1] - size[1] / 2);
    maxY = Math.max(maxY, pos[1] + size[1] / 2);
    minZ = Math.min(minZ, pos[2] - size[2] / 2);
    maxZ = Math.max(maxZ, pos[2] + size[2] / 2);
  };

  for (const p of spec.parts) visit(p.position, p.size);
  for (const s of spec.shapes ?? []) visit(s.position, s.size);

  if (!Number.isFinite(minX)) return 1;
  const maxSpan = Math.max(maxX - minX, maxY - minY, maxZ - minZ, 60);
  // Scales explode gaps proportionally to actual assembly size
  return Number(Math.max(0.65, Math.min(1.6, maxSpan / 260)).toFixed(2));
}

function buildGenericRule(
  group: string,
  pos: [number, number, number],
  center: [number, number, number],
  idx: number,
  scale: number
): ExplodeRule {
  const g = (v: number) => Math.round(v * scale);
  if (group === "frame") return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
  const dx = pos[0] - center[0];
  const dy = pos[1] - center[1];
  const dz = pos[2] - center[2];
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const az = Math.abs(dz);
  if (ay >= ax && ay >= az) {
    return { kind: "stack", axis: "y", direction: 1, order: Math.max(1, (idx % 4) + 1), gap: g(38 * ((idx % 3) + 1)) };
  }
  if (az >= ax) {
    return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(54) };
  }
  return { kind: "stack", axis: "x", direction: dx >= 0 ? 1 : -1, order: 1, gap: g(54) };
}

/**
 * Generates deterministic, assembly-scaled metadata + explosion rules for every part
 * and freeform shape in a DesignSpec. Never relies on AI guesses.
 */
export function buildAssemblyMetadata(spec: DesignSpec): Map<string, PartAssemblyMeta> {
  const family = detectFamily(spec);
  const scale = computeAssemblyScale(spec);
  const motors = spec.parts.filter((p) =>
    /motor_brushless|brushless|motor/.test(`${p.libraryKey} ${p.label}`.toLowerCase())
  );

  // Compute centroid for generic fallback dominant-axis rule
  const allPos: Array<[number, number, number]> = [
    ...spec.parts.map((p) => p.position),
    ...(spec.shapes ?? []).map((s) => s.position),
  ];
  const center: [number, number, number] = allPos.length
    ? [
        allPos.reduce((s, p) => s + p[0], 0) / allPos.length,
        allPos.reduce((s, p) => s + p[1], 0) / allPos.length,
        allPos.reduce((s, p) => s + p[2], 0) / allPos.length,
      ]
    : [0, 0, 0];

  const map = new Map<string, PartAssemblyMeta>();

  spec.parts.forEach((part, idx) => {
    const cls = classifySpecPart(part);
    let rule: ExplodeRule;
    switch (family) {
      case "drone": rule = buildDroneRule(part, null, motors, scale); break;
      case "car": rule = buildCarRule(part, null, scale); break;
      case "tank": rule = buildTankRule(part, null, scale); break;
      case "aircraft": rule = buildAircraftRule(part, null, motors, scale); break;
      case "hexapod": rule = buildHexapodRule(part, null, scale); break;
      case "robot_arm": rule = buildArmRule(part, null, scale); break;
      case "hand": rule = buildHandRule(part, null, scale); break;
      default: rule = buildGenericRule(cls.group, part.position, center, idx, scale); break;
    }
    map.set(part.id, {
      id: part.id,
      label: part.label,
      shortLabel: shortenPartLabel(part.label),
      libraryKey: part.libraryKey,
      group: cls.group,
      layer: cls.layer,
      isFreeformShape: false,
      explode: rule,
    });
  });

  (spec.shapes ?? []).forEach((shape, idx) => {
    const cls = classifyFreeformShape(shape);
    let rule: ExplodeRule;
    switch (family) {
      case "drone": rule = buildDroneRule(null, shape, motors, scale); break;
      case "car": rule = buildCarRule(null, shape, scale); break;
      case "tank": rule = buildTankRule(null, shape, scale); break;
      case "aircraft": rule = buildAircraftRule(null, shape, motors, scale); break;
      case "hexapod": rule = buildHexapodRule(null, shape, scale); break;
      case "robot_arm": rule = buildArmRule(null, shape, scale); break;
      case "hand": rule = buildHandRule(null, shape, scale); break;
      default: rule = buildGenericRule(cls.group, shape.position, center, idx, scale); break;
    }
    map.set(shape.id, {
      id: shape.id,
      label: shape.label,
      shortLabel: shortenPartLabel(shape.label),
      libraryKey: shape.kind,
      group: cls.group,
      layer: cls.layer,
      isFreeformShape: true,
      explode: rule,
    });
  });

  return map;
}
