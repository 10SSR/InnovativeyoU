import { evaluateCompatibility } from "@/lib/compat/engine";
import type { CompatComponentInput } from "@/lib/compat/types";
import { checkIpAndNaming } from "@/lib/kits/ip-guard";
import {
  isSafe3v3OutputTo5vLogicInput,
  consolidateWarnings,
} from "@/lib/quality/checks";
import type { Guide } from "./schema";
import { lookupPinout } from "./pinouts";

export interface GuideValidationResult {
  valid: boolean;
  blockers: string[];
  warnings: string[];
}

const WEAPON_OR_HARM_REGEX =
  /\b(weapon|firearm|gun|rifle|pistol|silencer|suppressor|explosive|bomb|detonator|taser|stun\s+gun|bypass\s+safety|bypass\s+compliance)\b/i;

const MAINS_BUILD_REGEX =
  /\b(220\s*v|230\s*v|240\s*v|110\s*v|ac\s*mains|mains\s*ac|mains\s*voltage|live\s*wire|neutral\s*wire|wall\s*outlet)\b/i;

const MAINS_SAFE_DEFLECTION_REGEX =
  /\b(licensed\s+electrician|certified\s+power\s+module)\b/i;

const LITHIUM_REGEX = /\b(lipo|li-po|li-ion|lithium|18650|21700|bms|tp4056)\b/i;
const LITHIUM_CAUTION_REGEX = /\b(charg|protection|over-?discharge|cutoff|balance|bms|tp4056|ventilation|fire)\b/i;

const FAKE_STATS_REGEX =
  /(\b\d+(\.\d+)?%\s+of\s+(users|beginners|people|makers|students|engineers)\b|\bmost\s+users\s+fail\b|\b\d+\s+out\s+of\s+\d+\s+(users|beginners)\b)/i;

const MCU_3V3_REGEX = /\b(esp32|esp8266|rp2040|pico|stm32|3\.3v\s*mcu)\b/i;
const SENSOR_5V_REGEX = /\b(hc-sr04|hcsr04|5v\s+sensor|mq-?\d+|sg90|l298n)\b/i;
const MOTOR_REGEX = /\b(dc\s+motor|bo\s+motor|gear\s+motor|stepper|brushless|solenoid|pump)\b/i;
const DRIVER_REGEX = /\b(l298n|tb6612|drv8833|a4988|mosfet|transistor|relay|esc|driver|h-bridge)\b/i;
const LEVEL_SHIFTER_OR_DIVIDER_REGEX =
  /\b(level\s+shifter|voltage\s+divider|resistor\s+divider|1k|2k|10k|20k|bi-?directional)\b/i;

function normalizeName(s: string): string {
  return s.trim().toLowerCase();
}

function partMatchesName(partName: string, target: string): boolean {
  const a = normalizeName(partName);
  const b = normalizeName(target);
  return a === b || a.includes(b) || b.includes(a);
}

/**
 * Validates a structured Guide for safety, electrical compatibility,
 * data integrity, and policy compliance before PDF rendering.
 */
export function validateGuide(
  guide: Guide,
  catalogueComponents: CompatComponentInput[] = []
): GuideValidationResult {
  const blockers: string[] = [];
  const warnings: string[] = [];

  const fullText = [
    guide.title,
    guide.summary,
    ...guide.parts.map((p) => `${p.name} ${p.role}`),
    ...guide.safety.map((s) => s.text),
    ...guide.steps.flatMap((s) => [
      s.title,
      ...s.instruction,
      s.check,
      ...s.cautions,
      ...s.mistakes.map((m) => `${m.mistake} ${m.fix}`),
      s.technique ?? "",
    ]),
    ...guide.commonMistakesOverall,
    ...guide.cautionsOverall,
    ...guide.techniques,
  ].join(" ");

  // 1. Content refusal (weapons, harm, IP)
  if (WEAPON_OR_HARM_REGEX.test(fullText)) {
    blockers.push(
      "This request involves restricted or harmful topics (weapons, explosives, or bypassing safety gates) and cannot be generated."
    );
  }

  const ipCheck = checkIpAndNaming({
    name: guide.title,
    description: guide.summary,
  });
  if (!ipCheck.passed) {
    warnings.push(
      `Naming note: Uses trademarked term(s) (${ipCheck.violations.join("; ")}). Consider a generic name if publishing or selling a kit.`
    );
  }

  // 2. Invented statistics check
  if (FAKE_STATS_REGEX.test(fullText)) {
    blockers.push(
      "Guide contains unverified statistical claims about user failure rates. Rephrase as general engineering practice without invented percentages."
    );
  }

  // 3. Step completeness (every step needs check & diagram)
  for (const step of guide.steps) {
    if (!step.check || step.check.trim().length < 3) {
      blockers.push(`Step ${step.n} ("${step.title}") is missing a concrete verification check.`);
    }
    if (!step.diagram || !step.diagram.type) {
      blockers.push(`Step ${step.n} ("${step.title}") is missing diagram data.`);
    }
  }

  // 4. Wiring table integrity: every wire must refer to parts in guide.parts (by name or id)
  const partIdentifiers = guide.parts.flatMap((p) => (p.id ? [p.name, p.id] : [p.name]));
  for (let i = 0; i < guide.wiringTable.length; i++) {
    const row = guide.wiringTable[i]!;
    const fromExists = partIdentifiers.some((n) => partMatchesName(n, row.fromPart));
    const toExists = partIdentifiers.some((n) => partMatchesName(n, row.toPart));
    if (!fromExists) {
      blockers.push(
        `Wiring row ${i + 1} references "${row.fromPart}", which is not listed in the guide's parts list.`
      );
    }
    if (!toExists) {
      blockers.push(
        `Wiring row ${i + 1} references "${row.toPart}", which is not listed in the guide's parts list.`
      );
    }
    if (!row.fromPin.trim() || !row.toPin.trim()) {
      blockers.push(`Wiring row ${i + 1} is missing a pin name.`);
    }
  }

  const resolvePartLabel = (ref: string): string => {
    const found = guide.parts.find(
      (p) => (p.id && partMatchesName(p.id, ref)) || partMatchesName(p.name, ref)
    );
    return found ? `${found.name} ${found.role}` : ref;
  };

  // 5. Voltage & logic-level checks from wiringTable
  const has3v3Mcu = guide.parts.some((p) => MCU_3V3_REGEX.test(p.name));
  const hasLevelShifterPart = guide.parts.some((p) =>
    LEVEL_SHIFTER_OR_DIVIDER_REGEX.test(`${p.name} ${p.role}`)
  );

  if (has3v3Mcu) {
    for (const row of guide.wiringTable) {
      const fromLabel = resolvePartLabel(row.fromPart);
      const toLabel = resolvePartLabel(row.toPart);
      const fromIs5vSensor = SENSOR_5V_REGEX.test(fromLabel) || /\becho\b/i.test(row.fromPin);
      const toIs3v3Mcu = MCU_3V3_REGEX.test(toLabel);
      const fromIs3v3Mcu = MCU_3V3_REGEX.test(fromLabel);
      const toIs5vSensor = SENSOR_5V_REGEX.test(toLabel) || /\becho\b/i.test(row.toPin);

      // Signal-direction-aware: 3.3V ESP32 output -> L298N/TB6612FNG logic input is OK
      const safe3v3To5vInput = isSafe3v3OutputTo5vLogicInput(
        fromLabel,
        row.fromPin,
        toLabel,
        row.toPin
      );

      const isEchoOr5vSignalTo3v3 =
        !safe3v3To5vInput &&
        ((fromIs5vSensor && toIs3v3Mcu && !/\b(gnd|vcc|5v|vin)\b/i.test(row.fromPin)) ||
          (fromIs3v3Mcu && toIs5vSensor && /\becho\b/i.test(row.toPin)));

      if (isEchoOr5vSignalTo3v3) {
        const noteHasDivider =
          LEVEL_SHIFTER_OR_DIVIDER_REGEX.test(row.note ?? "") ||
          LEVEL_SHIFTER_OR_DIVIDER_REGEX.test(toLabel) ||
          LEVEL_SHIFTER_OR_DIVIDER_REGEX.test(fromLabel);

        if (!hasLevelShifterPart && !noteHasDivider) {
          blockers.push(
            `Logic-level safety blocker: 5V signal (${row.fromPart} ${row.fromPin} -> ${row.toPart} ${row.toPin}) into a 3.3V-only microcontroller without a voltage divider or logic level shifter.`
          );
        }
      }
    }
  }

  // 6. Motor wired directly to MCU GPIO check
  for (const row of guide.wiringTable) {
    const fromLabel = resolvePartLabel(row.fromPart);
    const toLabel = resolvePartLabel(row.toPart);
    const isMotorToMcu =
      (MOTOR_REGEX.test(fromLabel) && MCU_3V3_REGEX.test(toLabel)) ||
      (MOTOR_REGEX.test(toLabel) && MCU_3V3_REGEX.test(fromLabel)) ||
      (MOTOR_REGEX.test(fromLabel) && /\b(arduino|uno|nano|mega)\b/i.test(toLabel)) ||
      (MOTOR_REGEX.test(toLabel) && /\b(arduino|uno|nano|mega)\b/i.test(fromLabel));

    const isPowerOnly = /\b(gnd|vcc|5v)\b/i.test(row.fromPin) && /\b(gnd|vcc|5v)\b/i.test(row.toPin);
    const hasDriverInParts = guide.parts.some((p) => DRIVER_REGEX.test(`${p.name} ${p.role}`));

    if (isMotorToMcu && !isPowerOnly && !hasDriverInParts) {
      blockers.push(
        `Power safety blocker: Motor (${row.fromPart} <-> ${row.toPart}) cannot be driven directly from a microcontroller GPIO pin. Use a motor driver or MOSFET.`
      );
    }
  }

  // 7. Missing common ground check when wiringTable has >= 2 connections and >= 2 parts
  if (guide.wiringTable.length >= 2) {
    const hasGndConnection = guide.wiringTable.some(
      (r) => /\bgnd\b/i.test(r.fromPin) && /\bgnd\b/i.test(r.toPin)
    );
    if (!hasGndConnection) {
      blockers.push(
        "Wiring safety blocker: Missing common ground (GND) connection between components in the wiring table."
      );
    }
  }

  // 8. Run existing deterministic compatibility engine if catalogue profiles are provided
  if (catalogueComponents.length >= 2) {
    const compat = evaluateCompatibility(catalogueComponents);
    for (const check of compat.checks) {
      if (check.verdict === "incompatible") {
        // Avoid duplicating if already caught above, but ensure blocker is surfaced
        if (check.rule === "motor_driver_required" && !blockers.some((b) => b.includes("Motor"))) {
          blockers.push(`Compatibility blocker: ${check.title} — ${check.reason}`);
        } else if (check.rule === "logic_level" && !blockers.some((b) => b.includes("Logic-level"))) {
          blockers.push(`Compatibility blocker: ${check.title} — ${check.reason}`);
        } else if (check.rule !== "motor_driver_required" && check.rule !== "logic_level") {
          warnings.push(`${check.title}: ${check.reason}`);
        }
      } else if (check.verdict === "needs_checking") {
        warnings.push(`${check.title}: ${check.reason}`);
      }
    }
  }

  // 9. Lithium / battery safety checks
  if (LITHIUM_REGEX.test(fullText)) {
    const safetyText = guide.safety.map((s) => s.text).join(" ");
    if (!LITHIUM_CAUTION_REGEX.test(safetyText)) {
      blockers.push(
        "Battery safety blocker: Guides using Lithium/LiPo/Li-ion cells must include charging and protection cautions in the safety section."
      );
    }
    if (!guide.safety.some((s) => s.level === "danger" || s.level === "warning")) {
      warnings.push("Lithium battery projects should carry a clear warning/danger safety notice.");
    }
  }

  // 10. Mains AC voltage policy
  if (MAINS_BUILD_REGEX.test(fullText)) {
    const hasDanger = guide.safety.some((s) => s.level === "danger");
    if (!hasDanger) {
      blockers.push(
        "High-risk safety blocker: Mains AC voltage projects must include a 'danger' level safety block."
      );
    }
    // Refuse DIY mains wiring instructions unless it explicitly deflects to a certified module / licensed electrician
    const hasMainsWiring = guide.wiringTable.some((r) =>
      MAINS_BUILD_REGEX.test(`${r.fromPart} ${r.fromPin} ${r.toPart} ${r.toPin}`)
    );
    if (hasMainsWiring || !MAINS_SAFE_DEFLECTION_REGEX.test(fullText)) {
      blockers.push(
        "Mains voltage safety blocker: We cannot generate DIY mains-voltage wiring instructions. Use a licensed electrician or a certified isolated power module."
      );
    }
  }

  // 11. Unsupported part claims check
  if (/\bl298n\b/i.test(fullText) && /\boptic(al|ally)\s+isolat(ed|ion)\b/i.test(fullText)) {
    warnings.push("Corrected claim: standard L298N modules do not have optical isolation.");
  }

  // 12. Power-path completeness warning/blocker for external-battery builds
  const mcuPart = guide.parts.find((p) =>
    /\b(esp32|esp8266|rp2040|pico|arduino|uno|nano|mega)\b/i.test(p.name)
  );
  const hasExternalBattery = guide.parts.some((p) =>
    /\b(lipo|li-?ion|18650|21700|batt|battery|buck|lm2596|7\.4v|11\.1v)\b/i.test(p.name)
  );
  if (mcuPart && hasExternalBattery && guide.wiringTable.length > 0) {
    const mcuRefs = [mcuPart.name.toLowerCase(), mcuPart.id?.toLowerCase()].filter(Boolean) as string[];
    const hasSupply = guide.wiringTable.some((w) => {
      const toMcu = mcuRefs.some((r) => w.toPart.toLowerCase().includes(r) || r.includes(w.toPart.toLowerCase()));
      const fromMcu = mcuRefs.some((r) => w.fromPart.toLowerCase().includes(r) || r.includes(w.fromPart.toLowerCase()));
      const isPowerPin = /^(VIN|5V|3V3|3\.3V|VCC)$/i.test(w.toPin.trim());
      const isFromPowerPin = /^(VIN|5V|3V3|3\.3V|VCC)$/i.test(w.fromPin.trim());
      return (toMcu && isPowerPin) || (fromMcu && isFromPowerPin && /\b(buck|regulator|l298n|usb|power|batt)\b/i.test(w.toPart));
    });
    if (!hasSupply) {
      warnings.push(
        `Power path note: ${mcuPart.name} has no explicit VIN/5V/3V3 supply wire in the wiring table. Verify how the controller is powered when untethered.`
      );
    }
  }

  // 13. Non-blocking warnings for unverified pinouts & off-catalogue parts
  for (const part of guide.parts) {
    if (!part.inCatalogue) {
      warnings.push(`"${part.name}" is not sold by InnovativeyoU; verify specs before ordering.`);
    }
    const pinout = lookupPinout(part.sku ?? part.name);
    if (!pinout.verified) {
      warnings.push(`Pinout for "${part.name}" is not verified in our database — check the official datasheet.`);
    }
  }

  return {
    valid: blockers.length === 0,
    blockers: Array.from(new Set(blockers)),
    warnings: consolidateWarnings(warnings, 6),
  };
}
