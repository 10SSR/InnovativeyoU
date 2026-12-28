import type { SpecPart } from "../../spec-schema";
import type { FreeformShape } from "../../spec-v2";
import type { ExplodeRule } from "../types";

/**
 * Tank explosion plan:
 * - Armored hull stays fixed as the central reference.
 * - Left & right track units (track loop, sprocket, idler, all road wheels, side skirts) slide cleanly
 *   outward laterally along Z as coherent track pods (same gap for every piece of a track pod!).
 * - Turret bearing ring lifts half-way between hull deck and turret.
 * - Entire turret unit (shell, mantlet, hatches, cupola, smoke launchers, antenna, searchlight, ERA)
 *   lifts straight UP as ONE coherent sub-assembly!
 * - Main gun barrel (+ fume extractor + muzzle brake) lifts with the turret AND slides forward (+X).
 * - Internal electronics (motors, L298N, ESP32, battery, turret servo) lift cleanly between hull & turret.
 */
export function buildTankRule(
  part: SpecPart | null,
  shape: FreeformShape | null,
  scale: number
): ExplodeRule {
  const g = (v: number) => Math.round(v * scale);
  if (part) {
    const k = `${part.libraryKey} ${part.label}`.toLowerCase();
    if (/chassis|floor/.test(k)) return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
    if (/turret_servo|turret/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(78) };
    if (/motor|n20/.test(k)) return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(34) };
    if (/battery|18650|lipo/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(44) };
    if (/driver|l298/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(56) };
    if (/esp32|arduino|mcu|controller/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 3, gap: g(64) };
    if (/wheel/.test(k)) return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(66) };
    return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(50) };
  }
  if (shape) {
    const sg = `${shape.group} ${shape.label} ${shape.id}`.toLowerCase();
    if (/track_side_skirt|skirt_panel/.test(sg)) {
      return { kind: "lateral", axis: "z", direction: 1, order: 2, gap: g(96) };
    }
    if (/^drive\b|track|sprocket|idler|road_wheel/.test(sg)) {
      // Every piece of a track pod moves outward identically so the track pod reads as one coherent unit
      return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(66) };
    }
    if (/turret_ring/.test(sg)) {
      return { kind: "lift", axis: "y", direction: 1, order: 2, gap: g(64) };
    }
    if (/^barrel\b|gun_barrel|bore_evacuator|muzzle_brake/.test(sg)) {
      // Barrel lifts to turret height AND slides forward along +X (using compound parentId = turret_shell if present)
      return {
        kind: "follow-parent",
        axis: "x",
        direction: 1,
        order: 4,
        gap: g(68),
        parentId: "turret_shell",
      };
    }
    if (/^turret\b|turret_shell|casemate_shell|mantlet|cupola|hatch|smoke|searchlight|turret_antenna|era_cheek/.test(sg)) {
      if (/driver_hatch/.test(sg)) return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
      return { kind: "lift", axis: "y", direction: 1, order: 4, gap: g(116) };
    }
    // Hull, glacis, fenders, engine deck, spare tracks, tow hooks stay as base hull unit
    return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
  }
  return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
}
