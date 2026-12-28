import type { DesignSpec, SpecPart } from "../../spec-schema";
import type { FreeformShape } from "../../spec-v2";
import { findNearestMotorId } from "../metadata";
import type { ExplodeRule } from "../types";

export function buildDroneRule(
  part: SpecPart | null,
  shape: FreeformShape | null,
  motors: SpecPart[],
  scale: number
): ExplodeRule {
  const g = (v: number) => Math.round(v * scale);
  if (part) {
    const k = `${part.libraryKey} ${part.label}`.toLowerCase();
    if (/propeller|\bprop\b/.test(k)) {
      return {
        kind: "follow-parent",
        axis: "y",
        direction: 1,
        order: 3,
        gap: g(56),
        parentId: findNearestMotorId(part, motors),
      };
    }
    if (/motor_brushless|motor/.test(k)) {
      return { kind: "radial-along-arm", axis: "radial", direction: 1, order: 1, gap: g(44) };
    }
    if (/frame/.test(k)) {
      return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
    }
    if (/battery_strap|strap/.test(k)) {
      return { kind: "stack", axis: "y", direction: -1, order: -2, gap: g(64) };
    }
    if (/battery|lipo/.test(k)) {
      return { kind: "stack", axis: "y", direction: -1, order: -1, gap: g(38) };
    }
    if (/esc/.test(k)) {
      return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(34) };
    }
    if (/flight_controller|\bfc\b/.test(k)) {
      return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(68) };
    }
    if (/receiver|\brx\b|antenna/.test(k)) {
      return { kind: "stack", axis: "y", direction: 1, order: 3, gap: g(100) };
    }
    if (/camera|gimbal|sensor/.test(k)) {
      return { kind: "stack", axis: "x", direction: 1, order: 1, gap: g(58) };
    }
    return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(78) };
  }
  if (shape) {
    const sg = `${shape.group} ${shape.label}`.toLowerCase();
    if (/skid|landing|leg/.test(sg)) {
      return { kind: "retract", axis: "y", direction: -1, order: -1, gap: g(46) };
    }
    if (/canopy|shell|top|hood|cover|body|aero/.test(sg)) {
      return { kind: "lift", axis: "y", direction: 1, order: 4, gap: g(126) };
    }
    if (/gimbal|camera|payload/.test(sg)) {
      return { kind: "stack", axis: "x", direction: 1, order: 1, gap: g(60) };
    }
    if (/guard|protection/.test(sg)) {
      return { kind: "lift", axis: "y", direction: 1, order: 1, gap: g(28) };
    }
    if (/antenna|electronics/.test(sg)) {
      return { kind: "lift", axis: "y", direction: 1, order: 4, gap: g(126) };
    }
    return { kind: "lift", axis: "y", direction: 1, order: 2, gap: g(64) };
  }
  return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
}

export function isDroneSpec(spec: DesignSpec): boolean {
  const c = `${spec.family ?? ""} ${spec.title} ${spec.summary} ${spec.variant ?? ""}`.toLowerCase();
  return /drone|quad|hexacopter|octocopter|uav|fpv/.test(c);
}
