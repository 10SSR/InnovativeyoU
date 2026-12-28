import type { SpecPart } from "../../spec-schema";
import type { FreeformShape } from "../../spec-v2";
import type { ExplodeRule } from "../types";

/**
 * Car explosion plan:
 * - Chassis stays fixed as the reference frame.
 * - Entire body shell (body, cabin, style, aero, lights, cargo) lifts straight UP as ONE coherent piece
 *   so spoilers, fins, scoops and cabin NEVER detach weirdly from the body!
 * - Wheels & motors slide cleanly outward along Z axles.
 * - Battery, ESC/driver, and MCU spread cleanly in X/Y inside the space between chassis and shell.
 */
export function buildCarRule(
  part: SpecPart | null,
  shape: FreeformShape | null,
  scale: number
): ExplodeRule {
  const g = (v: number) => Math.round(v * scale);
  if (part) {
    const k = `${part.libraryKey} ${part.label}`.toLowerCase();
    if (/wheel/.test(k)) return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(56) };
    if (/motor|n20|dc/.test(k)) return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(28) };
    if (/chassis|plate/.test(k)) return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
    if (/battery|18650|lipo/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 1, gap: g(42) };
    if (/driver|l298|tb6612|esc/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(64) };
    if (/arduino|esp32|pico|mcu|controller/.test(k)) return { kind: "stack", axis: "y", direction: 1, order: 3, gap: g(78) };
    if (/ultrasonic|hc-?sr04|sensor|camera|servo/.test(k)) return { kind: "stack", axis: "x", direction: 1, order: 1, gap: g(52) };
    return { kind: "stack", axis: "y", direction: 1, order: 2, gap: g(52) };
  }
  if (shape) {
    const sg = `${shape.group} ${shape.label}`.toLowerCase();
    if (/wheel|tire|rim/.test(sg)) {
      return { kind: "lateral", axis: "z", direction: 1, order: 1, gap: g(56) };
    }
    // Single coherent upper body shell lift (same gap across body/cabin/aero/style/lights!)
    return { kind: "lift", axis: "y", direction: 1, order: 4, gap: g(160) };
  }
  return { kind: "fixed", axis: "y", direction: 1, order: 0, gap: 0 };
}
