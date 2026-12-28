import type { SpecPart } from "../../spec-schema";
import type { FreeformShape } from "../../spec-v2";
import { findNearestMotorId } from "../metadata";
import type { ExplodeRule } from "../types";

/**
 * Aircraft explosion plan:
 * - Fuselage stays fixed as center datum.
 * - Main wing lifts straight UP (symmetric, never sideways!).
 * - Canopy lifts cleanly above fuselage/wing.
 * - Tailplane & vertical fin slide cleanly aft (-X).
 * - Nose motor moves forward (+X), propeller moves further forward (+X) ahead of its paired motor.
 * - Electronics stack neatly above the fuselage (battery/FC/RX) with clear spacing.
 * - Landing gear drops below fuselage (floor-lift pass ensures everything stays >= y=0!).
 */
export function buildAircraftRule(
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
        axis: "x",
        direction: 1,
        order: 2,
        gap: g(44),
        parentId: findNearestMotorId(part, motors),
      };
    }
    if (/motor/.test(k)) return { kind: "stack", axis: "x", direction: 1, order: 1, gap: g(42) };
    if (/battery/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(48) };
    if (/esc|fc|avionics|arduino|esp32/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(76) };
    if (/receiver|\brx\b/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 3, gap: g(100) };
    if (/servo/.test(k)) return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(38) };
    return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(40) };
  }
  if (shape) {
    const sg = `${shape.group} ${shape.label} ${shape.id}`.toLowerCase();
    if (/underwing|pod/.test(sg)) return { kind: "lift", axis: "y", direction: -1, order: -1, gap: g(32) };
    if (/wing|aileron/.test(sg)) return { kind: "lift", axis: "y", direction: 1, order: 3, gap: g(118) };
    if (/tail|fin|stabilizer|elevator|rudder/.test(sg)) return { kind: "stack", axis: "x", direction: -1, order: 1, gap: g(82) };
    if (/canopy|hatch|cockpit/.test(sg)) return { kind: "lift", axis: "y", direction: 1, order: 4, gap: g(152) };
    if (/landing|gear|wheel|strut/.test(sg)) return { kind: "retract", axis: "y", direction: -1, order: -1, gap: g(36) };
    if (/pitot/.test(sg)) return { kind: "stack", axis: "x", direction: 1, order: 1, gap: g(40) };
    return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
  }
  return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
}
