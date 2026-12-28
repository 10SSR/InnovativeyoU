import type { SpecPart } from "../../spec-schema";
import type { FreeformShape } from "../../spec-v2";
import type { ExplodeRule } from "../types";

/**
 * Hexapod explosion plan:
 * - Lower body plate stays fixed.
 * - Upper deck plate lifts cleanly straight UP.
 * - Electronics & battery separate into a crisp vertical stack BETWEEN lower and upper deck
 *   (so battery NEVER drops below the ground grid!).
 * - Legs & servos move radially outward from body center along each leg's own angle.
 */
export function buildHexapodRule(
  part: SpecPart | null,
  shape: FreeformShape | null,
  scale: number
): ExplodeRule {
  const g = (v: number) => Math.round(v * scale);
  if (part) {
    const k = `${part.libraryKey} ${part.label} ${part.id}`.toLowerCase();
    if (/plate|chassis|frame|body/.test(k)) {
      return part.position[1] > 28
        ? { kind: "lift", axis: "y", direction: 1, order: 3, gap: g(96) }
        : { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
    }
    if (/battery/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(32) };
    if (/arduino|esp32|controller|mcu|driver|pca/.test(k)) {
      return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(60) };
    }
    if (/sensor|hc_sr04|ultrasonic|mast/.test(k)) {
      return { kind: "stack", axis: "x", direction: 1, order: 1, gap: g(44) };
    }
    if (/tibia|foot/.test(k)) {
      return { kind: "radial-along-arm", axis: "radial", direction: 1, order: 2, gap: g(58) };
    }
    if (/servo|leg|femur|coxa/.test(k)) {
      return { kind: "radial-along-arm", axis: "radial", direction: 1, order: 1, gap: g(38) };
    }
    return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(46) };
  }
  if (shape) {
    const sg = `${shape.group} ${shape.label}`.toLowerCase();
    if (/mast|sensor/.test(sg)) return { kind: "lift", axis: "y", direction: 1, order: 4, gap: g(120) };
    return { kind: "lift", axis: "y", direction: 1, order: 3, gap: g(96) };
  }
  return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
}

/**
 * Robot arm explosion plan:
 * - Turntable base fixed.
 * - Electronics (Arduino, battery) slide cleanly aft (-X), never down through the floor.
 * - Joint links separate along their vertical/forward kinematic stack:
 *   base -> collar -> waist -> shoulder -> lower arm -> elbow -> forearm -> wrist -> gripper.
 */
export function buildArmRule(
  part: SpecPart | null,
  shape: FreeformShape | null,
  scale: number
): ExplodeRule {
  const g = (v: number) => Math.round(v * scale);
  if (part) {
    const k = `${part.libraryKey} ${part.label} ${part.id}`.toLowerCase();
    if (/base/.test(k)) return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
    if (/battery|power/.test(k)) return { kind: "stack", axis: "x", direction: -1, order: 1, gap: g(48) };
    if (/arduino|esp32|controller|driver/.test(k)) return { kind: "stack", axis: "x", direction: -1, order: 1, gap: g(48) };
    if (/waist/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(24) };
    if (/shoulder/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(44) };
    if (/elbow/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 3, gap: g(78) };
    if (/wrist/.test(k)) return { kind: "follow-parent", axis: "x", direction: 1, order: 4, gap: g(44), parentId: "link2_beam" };
    if (/gripper|claw/.test(k)) return { kind: "follow-parent", axis: "x", direction: 1, order: 5, gap: g(88), parentId: "link2_beam" };
    return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(42) };
  }
  if (shape) {
    const sg = `${shape.id} ${shape.label}`.toLowerCase();
    if (/collar/.test(sg)) return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(16) };
    if (/link1|lower/.test(sg)) return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(58) };
    if (/link2|forearm|upper/.test(sg)) return { kind: "stack", axis: "y", direction: 1, order: 3, gap: g(80) };
    return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(48) };
  }
  return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
}

/**
 * Bionic hand explosion plan:
 * - Sculpted palm core stays fixed as center datum.
 * - Forearm cuff & wrist slide cleanly aft (-X) along the forearm axis.
 * - Servos, Arduino & battery lift straight UP (+Y) above the forearm servo bay (NEVER down through floor!).
 * - All 5 fingers slide outward along their natural longitudinal extension axis (+X, angled slightly for thumb).
 */
export function buildHandRule(
  part: SpecPart | null,
  shape: FreeformShape | null,
  scale: number
): ExplodeRule {
  const g = (v: number) => Math.round(v * scale);
  if (part) {
    const k = `${part.libraryKey} ${part.label} ${part.id}`.toLowerCase();
    if (/palm/.test(k)) return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
    if (/servo|motor|actuator/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(44) };
    if (/arduino|esp32|nano|controller|board/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(76) };
    if (/battery/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 3, gap: g(104) };
    return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(44) };
  }
  if (shape) {
    const sg = `${shape.group} ${shape.label} ${shape.id}`.toLowerCase();
    if (/dist/.test(sg)) return { kind: "stack", axis: "x", direction: 1, order: 3, gap: g(76) };
    if (/mid/.test(sg)) return { kind: "stack", axis: "x", direction: 1, order: 2, gap: g(50) };
    if (/prox|knuckle|finger/.test(sg)) return { kind: "stack", axis: "x", direction: 1, order: 1, gap: g(26) };
    if (/thumb/.test(sg)) return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(34) };
    if (/forearm|wpad|wrist_pad/.test(sg)) return { kind: "stack", axis: "x", direction: -1, order: -2, gap: g(56) };
    if (/wrist|cuff/.test(sg)) return { kind: "stack", axis: "x", direction: -1, order: -1, gap: g(28) };
    if (/accent|tendon|plate/.test(sg)) return { kind: "lift", axis: "y", direction: 1, order: 1, gap: g(32) };
    return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
  }
  return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
}
