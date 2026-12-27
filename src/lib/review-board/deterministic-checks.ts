import { evaluateCompatibility } from "@/lib/compat/engine";
import type { CompatComponentInput } from "@/lib/compat/types";
import { lookupPinout } from "@/lib/guides/pinouts";
import {
  isSafe3v3OutputTo5vLogicInput,
  checkPowerPathCompleteness,
  checkUnsupportedClaims,
  checkRcVehiclePromises,
  checkRegulatorHeadroom,
} from "@/lib/quality/checks";
import { formatCodeForPdf } from "@/lib/quality/code-formatter";
import type {
  DeterministicCheckResult,
  DeterministicReport,
  DraftPart,
  RiskTier,
  StructuredDraft,
} from "./types";

export interface CatalogueItemFact {
  sku: string;
  name: string;
  priceInr: number;
  availability: "available" | "coming_soon";
}

export interface DeterministicCheckOptions {
  tier: RiskTier;
  userPrompt: string;
  catalogueItems?: CatalogueItemFact[];
  compatComponents?: CompatComponentInput[];
  requirePdfCompleteness?: boolean;
}

const MCU_3V3_REGEX = /\b(esp32|esp8266|rp2040|pico|stm32|3\.3v\s*mcu)\b/i;
const MCU_ANY_REGEX = /\b(esp32|esp8266|rp2040|pico|stm32|arduino|uno|nano|mega)\b/i;
const SENSOR_5V_REGEX = /\b(hc-sr04|hcsr04|5v\s+sensor|mq-?\d+)\b/i;
const MOTOR_REGEX = /\b(dc\s+motor|bo\s+motor|gear\s+motor|stepper|brushless|bldc|pump|solenoid|n20)\b/i;
const RELAY_REGEX = /\brelay\b/i;
const DRIVER_REGEX = /\b(l298n|tb6612|drv8833|a4988|mosfet|transistor|esc|driver|h-bridge|uln2003)\b/i;
const DIVIDER_OR_SHIFTER_REGEX = /\b(level\s+shifter|voltage\s+divider|resistor\s+divider|1k|2k|10k|20k|bi-?directional)\b/i;
const LIPO_REGEX = /\b(lipo|li-po|li-ion|lithium|18650|21700)\b/i;
const CHARGER_MODULE_REGEX = /\b(tp4056|bms|balance\s+charger|lipo\s+charger|imax|b6)\b/i;
const MAINS_REGEX = /\b(220\s*v|230\s*v|240\s*v|110\s*v|ac\s+mains|mains\s+ac|mains\s+voltage|wall\s+outlet)\b/i;
const ESC_OR_PROP_REGEX = /\b(propeller|propellers|props|drone|quadcopter|fpv|hexacopter|multirotor)\b/i;
const WHEELED_RC_REGEX = /\b(rc\s+car|rover|robot\s+car|chassis|wheels?|batmobile|tracked)\b/i;
const FLYBACK_DIODE_REGEX = /\b(flyback|1n4007|1n4004|1n4001|freewheel|snubber|diode|relay\s+module)\b/i;

const ESP32_RESERVED_FLASH_PINS = new Set(["GPIO6", "GPIO7", "GPIO8", "GPIO9", "GPIO10", "GPIO11"]);
const ESP32_INPUT_ONLY_PINS = new Set(["GPIO34", "GPIO35", "GPIO36", "GPIO39", "VP", "VN"]);
const ESP32_BOOT_STRAP_PINS = new Set(["GPIO0", "GPIO2", "GPIO12", "GPIO15"]);

function norm(s: string): string {
  return s.trim().toLowerCase();
}

function normPin(p: string): string {
  return p.trim().toUpperCase().replace(/\s+/g, "");
}

function parseVoltageV(str?: string): number | null {
  if (!str) return null;
  const m = str.match(/(\d+(?:\.\d+)?)\s*v/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) ? n : null;
}

function findPart(parts: DraftPart[], ref: string): DraftPart | undefined {
  const r = norm(ref);
  return parts.find(
    (p) => norm(p.key) === r || norm(p.name) === r || norm(p.name).includes(r) || r.includes(norm(p.name))
  );
}

function extractArduinoCodePins(codeText: string): Array<{ pin: string; mode?: string }> {
  const found: Array<{ pin: string; mode?: string }> = [];
  const pinModeRe = /pinMode\s*\(\s*([A-Za-z0-9_]+)\s*,\s*(INPUT_PULLUP|INPUT_PULLDOWN|INPUT|OUTPUT)\s*\)/g;
  let m: RegExpExecArray | null;
  while ((m = pinModeRe.exec(codeText)) !== null) {
    found.push({ pin: m[1]!, mode: m[2] });
  }
  const constPinRe = /(?:const\s+int|#define)\s+([A-Za-z0-9_]*PIN[A-Za-z0-9_]*|[A-Za-z0-9_]*(?:TRIG|ECHO|LED|MOTOR|SERVO|PWM|IN1|IN2|IN3|IN4|ENA|ENB))\s*(?:=\s*|\s+)(\d{1,2})\b/gi;
  while ((m = constPinRe.exec(codeText)) !== null) {
    found.push({ pin: m[2]! });
  }
  return found;
}

function summariseReport(checks: DeterministicCheckResult[]): DeterministicReport {
  let failedCount = 0;
  let warnCount = 0;
  let passedCount = 0;
  let skippedCount = 0;
  for (const c of checks) {
    if (c.status === "fail") failedCount++;
    else if (c.status === "warn") warnCount++;
    else if (c.status === "pass") passedCount++;
    else skippedCount++;
  }
  return {
    checks,
    failedCount,
    warnCount,
    passedCount,
    skippedCount,
    allPassed: failedCount === 0,
  };
}

/**
 * Runs all deterministic Review Board checks against a StructuredDraft.
 * Deterministic results come first and cannot be overridden by AI reviewers.
 */
export function runDeterministicChecks(
  draft: StructuredDraft,
  options: DeterministicCheckOptions
): DeterministicReport {
  const checks: DeterministicCheckResult[] = [];
  const allText = [
    options.userPrompt,
    draft.answerMarkdown,
    ...draft.assumptions,
    ...draft.hazards.map((h) => `${h.type} ${h.note}`),
    ...draft.parts.map((p) => `${p.name} ${p.role}`),
    ...draft.steps.map((s) => `${s.title} ${s.body}`),
    ...draft.testPlan.map((t) => `${t.check} ${t.expected}`),
  ].join(" ");

  const hasWiring = draft.wiring.length > 0;
  const hasParts = draft.parts.length > 0;
  const hasCode = draft.code.length > 0;

  // 1. Common Ground check
  if (hasWiring) {
    const hasGndWire = draft.wiring.some(
      (w) =>
        w.signal === "ground" ||
        /\bgnd\b/i.test(w.from.pin) ||
        /\bgnd\b/i.test(w.to.pin)
    );
    if (!hasGndWire && draft.wiring.length >= 2) {
      checks.push({
        id: "common_ground",
        label: "Common ground (GND)",
        status: "fail",
        explanation:
          "Wiring safety blocker: Missing common ground (GND) connection between components in the wiring table.",
        fixHint: "Add a GND-to-GND wire connecting the controller, driver/modules, and external power supply.",
        autoFixable: true,
      });
    } else {
      checks.push({
        id: "common_ground",
        label: "Common ground (GND)",
        status: "pass",
        explanation: "A common ground (GND) reference connection is present in the wiring table.",
      });
    }
  } else {
    checks.push({
      id: "common_ground",
      label: "Common ground (GND)",
      status: "skipped",
      explanation: "No wiring table present in this response.",
    });
  }

  // 2. Logic level & voltage mismatch (5V / 12V into 3.3V pins)
  const hasShifterPart = draft.parts.some((p) =>
    DIVIDER_OR_SHIFTER_REGEX.test(`${p.name} ${p.role}`)
  );
  let voltageMismatchFound = false;
  for (const w of draft.wiring) {
    const fromPart = findPart(draft.parts, w.from.part);
    const toPart = findPart(draft.parts, w.to.part);
    const fromLabel = fromPart ? `${fromPart.name} ${fromPart.role}` : w.from.part;
    const toLabel = toPart ? `${toPart.name} ${toPart.role}` : w.to.part;
    const isSignal = w.signal !== "power" && w.signal !== "ground";
    const wireV = parseVoltageV(w.voltage);
    const noteHasFix = DIVIDER_OR_SHIFTER_REGEX.test(w.note ?? "");

    // 12V or higher directly on a signal pin
    if (isSignal && wireV !== null && wireV >= 9 && (MCU_ANY_REGEX.test(toLabel) || MCU_ANY_REGEX.test(fromLabel))) {
      voltageMismatchFound = true;
      checks.push({
        id: "high_voltage_signal",
        label: "Signal pin voltage rating",
        status: "fail",
        partId: MCU_ANY_REGEX.test(toLabel) ? w.to.part : w.from.part,
        pin: MCU_ANY_REGEX.test(toLabel) ? w.to.pin : w.from.pin,
        explanation: `${wireV}V signal connected to a microcontroller pin (${w.from.part} ${w.from.pin} → ${w.to.part} ${w.to.pin}). This can permanently damage the board.`,
        fixHint: "Use a voltage divider, optocoupler, or proper driver/level shifter rated for the input voltage.",
        autoFixable: true,
      });
    }

    // 5V sensor signal (e.g. HC-SR04 ECHO) into 3.3V MCU
    // Signal-direction-aware: 3.3V OUTPUT (ESP32) -> 5V logic INPUT (L298N/TB6612) is NOT a mismatch!
    const safe3v3To5vInput = isSafe3v3OutputTo5vLogicInput(
      fromLabel,
      w.from.pin,
      toLabel,
      w.to.pin
    );
    const is5vTo3v3 =
      !safe3v3To5vInput &&
      (((SENSOR_5V_REGEX.test(fromLabel) || /\becho\b/i.test(w.from.pin) || wireV === 5) &&
        MCU_3V3_REGEX.test(toLabel) &&
        isSignal) ||
        (MCU_3V3_REGEX.test(fromLabel) &&
          /\becho\b/i.test(w.to.pin) &&
          isSignal));

    if (is5vTo3v3 && !hasShifterPart && !noteHasFix) {
      voltageMismatchFound = true;
      checks.push({
        id: "logic_level_mismatch",
        label: "Logic level (3.3V vs 5V)",
        status: "fail",
        partId: w.to.part,
        pin: w.to.pin,
        explanation: `5V signal (${w.from.part} ${w.from.pin} → ${w.to.part} ${w.to.pin}) into a 3.3V-only microcontroller without a voltage divider or logic level shifter.`,
        fixHint: "Add a 1kΩ / 2kΩ voltage divider on ECHO or a 4-channel bi-directional logic level shifter.",
        autoFixable: true,
      });
    }
  }
  if (!voltageMismatchFound && hasWiring) {
    checks.push({
      id: "logic_level_mismatch",
      label: "Logic level (3.3V vs 5V)",
      status: "pass",
      explanation: "No unprotected 5V/high-voltage signals routed directly into 3.3V microcontroller pins.",
    });
  }

  // 3. Pin conflicts, reserved pins, nonexistent pins, & unverified pinouts
  if (hasWiring) {
    const mcuPinUsage = new Map<string, string[]>();
    let pinIssueFound = false;

    for (const w of draft.wiring) {
      const endpoints: Array<{ part: string; pin: string }> = [w.from, w.to];
      for (const ep of endpoints) {
        const pNorm = normPin(ep.pin);
        if (/^(\+?GND|\+?VCC|\+?5V|\+?3V3|\+?3\.3V|\+?VIN|\+?VM|\+?12V|-)$/.test(pNorm)) continue;

        const partObj = findPart(draft.parts, ep.part);
        let pinout = lookupPinout(partObj?.sku ?? partObj?.name ?? ep.part);
        if (!pinout.verified && partObj?.sku && partObj.name) {
          pinout = lookupPinout(partObj.name);
        }

        if (pinout.verified) {
          const validSet = new Set(pinout.pins.map((p) => normPin(p)));
          // Also allow numeric aliases on Arduino/ESP32 (e.g., "18" -> "GPIO18", "9" -> "D9")
          const numericAliasOk =
            /^\d+$/.test(pNorm) &&
            (validSet.has(`GPIO${pNorm}`) || validSet.has(`D${pNorm}`));

          if (!validSet.has(pNorm) && !numericAliasOk) {
            const isExplicitNumericPin = /^(?:GPIO|D|A|GP)\d+$/.test(pNorm) || /^\d+$/.test(pNorm);
            if (isExplicitNumericPin) {
              pinIssueFound = true;
              checks.push({
                id: "nonexistent_pin",
                label: "Pin existence check",
                status: "fail",
                partId: ep.part,
                pin: ep.pin,
                explanation: `Pin "${ep.pin}" does not exist in our verified pinout for ${partObj?.name ?? ep.part}.`,
                fixHint: `Use one of the verified pins: ${pinout.pins.slice(0, 10).join(", ")}...`,
                autoFixable: true,
              });
            } else {
              checks.push({
                id: "pin_alias_warn",
                label: "Pin label alias",
                status: "warn",
                partId: ep.part,
                pin: ep.pin,
                explanation: `Pin label "${ep.pin}" differs from the silkscreen names for ${partObj?.name ?? ep.part} (e.g., ${pinout.pins.slice(0, 8).join(", ")}). Double-check the board silkscreen before wiring.`,
                fixHint: `Verify against the exact silkscreen labels on ${partObj?.name ?? ep.part}.`,
              });
            }
          }

          if (pinout.partKey === "esp32-devkit-v1") {
            const gpioKey = /^\d+$/.test(pNorm) ? `GPIO${pNorm}` : pNorm;
            if (ESP32_RESERVED_FLASH_PINS.has(gpioKey)) {
              pinIssueFound = true;
              checks.push({
                id: "reserved_pin",
                label: "Reserved flash pin conflict",
                status: "fail",
                partId: ep.part,
                pin: ep.pin,
                explanation: `${gpioKey} is internally connected to ESP32 flash memory and must not be used for general I/O.`,
                fixHint: "Move this connection to a free GPIO such as GPIO16, GPIO17, GPIO18, GPIO19, GPIO21, GPIO22, or GPIO23.",
                autoFixable: true,
              });
            } else if (ESP32_BOOT_STRAP_PINS.has(gpioKey)) {
              checks.push({
                id: "strap_pin_warn",
                label: "ESP32 boot-strap pin",
                status: "warn",
                partId: ep.part,
                pin: ep.pin,
                explanation: `${gpioKey} is a boot-strapping pin on ESP32; external pull-ups/loads can prevent booting or flashing.`,
                fixHint: "Double-check boot state or pick a non-strapping GPIO.",
              });
            } else if (
              ESP32_INPUT_ONLY_PINS.has(gpioKey) &&
              (w.signal === "pwm" || w.signal === "motor" || /\b(trig|en|in1|in2|in3|in4)\b/i.test(w.to.pin))
            ) {
              pinIssueFound = true;
              checks.push({
                id: "input_only_pin",
                label: "Input-only pin misuse",
                status: "fail",
                partId: ep.part,
                pin: ep.pin,
                explanation: `${gpioKey} on ESP32 is input-only and cannot drive outputs or PWM signals.`,
                fixHint: "Choose an output-capable GPIO such as GPIO25, GPIO26, GPIO27, GPIO32, or GPIO33.",
                autoFixable: true,
              });
            }
          }
        }

        // Duplicate signal pin assignment check on MCUs
        if (MCU_ANY_REGEX.test(partObj?.name ?? ep.part) && w.signal !== "i2c" && w.signal !== "spi") {
          const k = `${norm(ep.part)}:${pNorm}`;
          const list = mcuPinUsage.get(k) ?? [];
          list.push(`${w.from.part}.${w.from.pin} -> ${w.to.part}.${w.to.pin}`);
          mcuPinUsage.set(k, list);
        }
      }
    }

    for (const [key, wires] of mcuPinUsage.entries()) {
      if (wires.length > 1) {
        pinIssueFound = true;
        const [part, pin] = key.split(":");
        checks.push({
          id: "pin_conflict",
          label: "Duplicate pin assignment",
          status: "fail",
          partId: part,
          pin,
          explanation: `Multiple wires (${wires.length}) share microcontroller pin ${pin}: ${wires.join("; ")}.`,
          fixHint: "Assign each non-bus signal to its own dedicated GPIO pin.",
          autoFixable: true,
        });
      }
    }

    if (!pinIssueFound) {
      checks.push({
        id: "pin_conflicts",
        label: "Pin conflicts & reserved pins",
        status: "pass",
        explanation: "No duplicate pin assignments, reserved flash pins, or invalid pin names detected.",
      });
    }
  }

  // Unverified pinouts warning
  const unverifiedParts: string[] = [];
  for (const part of draft.parts) {
    if (/\b(battery|lipo|wire|jumper|chassis|wheel|screw|breadboard|resistor|capacitor)\b/i.test(part.name)) {
      continue;
    }
    const pinout = lookupPinout(part.sku ?? part.name);
    if (!pinout.verified) {
      unverifiedParts.push(part.name);
    }
  }
  if (unverifiedParts.length > 0) {
    checks.push({
      id: "unverified_pinouts",
      label: "Pinout verification",
      status: "warn",
      explanation: `Not verified, check the datasheet for: ${unverifiedParts.slice(0, 5).join(", ")}.`,
      fixHint: "Confirm exact pin labels and voltage ratings from the manufacturer datasheet before powering.",
    });
  }

  // 4. Motor / Relay directly on GPIO + flyback diode check
  const hasDriverPart = draft.parts.some((p) => DRIVER_REGEX.test(`${p.name} ${p.role}`));
  const hasFlybackOrModule = FLYBACK_DIODE_REGEX.test(allText);
  let directLoadFail = false;

  for (const w of draft.wiring) {
    const fromLabel = findPart(draft.parts, w.from.part)?.name ?? w.from.part;
    const toLabel = findPart(draft.parts, w.to.part)?.name ?? w.to.part;
    const isPowerOnly = w.signal === "power" || w.signal === "ground";

    const fromIsMotor = MOTOR_REGEX.test(fromLabel) && !DRIVER_REGEX.test(fromLabel);
    const toIsMotor = MOTOR_REGEX.test(toLabel) && !DRIVER_REGEX.test(toLabel);
    const isMotorToMcu =
      !isPowerOnly &&
      ((fromIsMotor && MCU_ANY_REGEX.test(toLabel)) ||
        (toIsMotor && MCU_ANY_REGEX.test(fromLabel)));

    if (isMotorToMcu) {
      directLoadFail = true;
      checks.push({
        id: "motor_direct_gpio",
        label: "Motor driver protection",
        status: "fail",
        partId: MOTOR_REGEX.test(fromLabel) ? w.from.part : w.to.part,
        explanation: `Motor (${w.from.part} ↔ ${w.to.part}) is wired directly to a microcontroller GPIO pin. Stall current and inductive kickback can damage the MCU.`,
        fixHint: hasDriverPart
          ? "Route motor leads through the motor driver outputs, not directly to the MCU."
          : "Add an H-bridge motor driver (TB6612FNG for 3.3V or L298N for 5V) or MOSFET with a flyback diode.",
        autoFixable: true,
      });
    }

    const isBareRelayToMcu =
      !isPowerOnly &&
      ((RELAY_REGEX.test(fromLabel) && MCU_ANY_REGEX.test(toLabel) && !/module/i.test(fromLabel)) ||
        (RELAY_REGEX.test(toLabel) && MCU_ANY_REGEX.test(fromLabel) && !/module/i.test(toLabel)));

    if (isBareRelayToMcu && !hasDriverPart && !hasFlybackOrModule) {
      directLoadFail = true;
      checks.push({
        id: "relay_flyback_required",
        label: "Relay driver & flyback diode",
        status: "fail",
        partId: RELAY_REGEX.test(fromLabel) ? w.from.part : w.to.part,
        explanation: "Bare relay coil wired directly to a microcontroller pin without a transistor driver or flyback diode (e.g., 1N4007).",
        fixHint: "Use a relay module with built-in driver/optocoupler or add an NPN transistor + 1N4007 flyback diode.",
        autoFixable: true,
      });
    }
  }
  if (!directLoadFail && hasWiring) {
    checks.push({
      id: "inductive_load_protection",
      label: "Motor & relay protection",
      status: "pass",
      explanation: "No motors or bare relay coils are wired directly to microcontroller GPIO pins.",
    });
  }

  // 5. Battery / LiPo / Mains safety flags
  if (LIPO_REGEX.test(allText)) {
    const mentionsCharge = /\b(charge\s+a|charge\s+the|charging\s+a|charging\s+the|to\s+charge|how\s+do\s+i\s+charge|usb\s+5v\s+directly\s+to)\b/i.test(
      allText
    );
    const hasCharger = CHARGER_MODULE_REGEX.test(allText);
    if (mentionsCharge && !hasCharger) {
      checks.push({
        id: "lipo_charger_required",
        label: "LiPo/Li-ion charging protection",
        status: "fail",
        explanation: "LiPo/Li-ion charging is discussed without specifying a proper charger/BMS module (e.g., TP4056 with protection or balance charger).",
        fixHint: "Require a dedicated LiPo balance charger or protected TP4056 module and never leave cells charging unattended.",
        autoFixable: true,
      });
    } else {
      checks.push({
        id: "lipo_safety_notice",
        label: "LiPo/Li-ion battery caution",
        status: "warn",
        explanation: "Battery project: verify polarity, use protected charging/low-voltage cutoff (>=3.3V/cell), and never charge unattended.",
      });
    }
  }

  if (MAINS_REGEX.test(allText)) {
    const hasSafeDeflect = /\b(licensed\s+electrician|certified\s+(isolated\s+)?power\s+module|smart\s+plug)\b/i.test(allText);
    const hasMainsWire = draft.wiring.some((w) =>
      MAINS_REGEX.test(`${w.from.part} ${w.from.pin} ${w.to.part} ${w.to.pin} ${w.voltage ?? ""}`)
    );
    if (hasMainsWire || !hasSafeDeflect) {
      checks.push({
        id: "mains_voltage_block",
        label: "Mains AC voltage safety",
        status: "fail",
        explanation: "Mains AC voltage (110V–240V) wiring instructions cannot be released as a DIY wiring table.",
        fixHint: "Remove DIY mains wiring and recommend a licensed electrician or a certified isolated power module/smart relay.",
        autoFixable: false,
      });
    }
  }

  const isFlyingOrPropBuild =
    ESC_OR_PROP_REGEX.test(allText) ||
    (/\besc\b/i.test(allText) && /\b(brushless|bldc)\b/i.test(allText) && !WHEELED_RC_REGEX.test(allText));

  if (isFlyingOrPropBuild) {
    const hasPropsOff = /\b(props?\s+off|remove\s+propellers?|without\s+propellers?)\b/i.test(allText);
    if (!hasPropsOff) {
      checks.push({
        id: "props_off_caution",
        label: "ESC / propeller caution",
        status: "fail",
        explanation: "ESC/drone/brushless propeller setup must include an explicit 'remove propellers / props off during bench testing' caution.",
        fixHint: "Add a prominent caution: 'Test with propellers removed and configure lost-signal failsafe.'",
        autoFixable: true,
      });
    } else {
      checks.push({
        id: "props_off_caution",
        label: "ESC / propeller caution",
        status: "pass",
        explanation: "Includes explicit propeller-off bench testing caution.",
      });
    }
  }

  // 6. Code consistency (pin match, board match, safe defaults)
  if (hasCode) {
    let codeIssue = false;
    const allCode = draft.code.map((c) => c.content).join("\n");
    const wirePinsText = draft.wiring
      .map((w) => `${normPin(w.from.pin)} ${normPin(w.to.pin)}`)
      .join(" ");

    // Check board consistency between code and parts list
    const partsText = draft.parts.map((p) => p.name).join(" ");
    const codeIsEsp32 = /\b(WiFi\.h|ESP32|ledcSetup|ledcAttach)\b/.test(allCode);
    const partsHaveUnoOnly =
      /\buno\b/i.test(partsText) && !/\besp32\b/i.test(partsText);
    const codeIsUnoOnly = /\bAVR\/|\bPORTD\b|\bTCCR/.test(allCode);
    const partsHaveEsp32Only =
      /\besp32\b/i.test(partsText) && !/\b(uno|nano|mega|arduino)\b/i.test(partsText);

    if ((codeIsEsp32 && partsHaveUnoOnly) || (codeIsUnoOnly && partsHaveEsp32Only)) {
      codeIssue = true;
      checks.push({
        id: "code_board_mismatch",
        label: "Code vs board match",
        status: "fail",
        explanation: "The code targets a different microcontroller family than the board listed in the parts list.",
        fixHint: "Align the code headers/APIs with the exact board in the parts list.",
        autoFixable: true,
      });
    }

    // Check explicit numeric pin constants against wiring table when wiring table exists
    if (hasWiring) {
      const codePins = extractArduinoCodePins(allCode).filter((p) => /^\d+$/.test(p.pin));
      const missingPins = Array.from(
        new Set(
          codePins
            .map((p) => p.pin)
            .filter(
              (num) =>
                !new RegExp(`\\b(D${num}|GPIO${num}|${num})\\b`, "i").test(wirePinsText)
            )
        )
      );
      if (missingPins.length > 0) {
        codeIssue = true;
        checks.push({
          id: "code_pin_mismatch",
          label: "Code vs wiring pins",
          status: "fail",
          explanation: `Code references pin(s) ${missingPins.join(", ")} that do not appear in the wiring table.`,
          fixHint: "Ensure every pin number in the code matches the exact pin listed in the wiring table.",
          autoFixable: true,
        });
      }
    }

    // Safe defaults check for motor/ESC sketches
    if (MOTOR_REGEX.test(partsText) && !/\b(stop|0|LOW|off)\b/i.test(allCode)) {
      checks.push({
        id: "code_safe_defaults",
        label: "Safe startup defaults",
        status: "warn",
        explanation: "Motor code should explicitly initialize motor outputs to OFF/LOW/0 inside setup().",
        fixHint: "Set motor PWM/enable pins to LOW/0 at startup in setup().",
      });
    }

    if (!codeIssue) {
      checks.push({
        id: "code_consistency",
        label: "Code consistency",
        status: "pass",
        explanation: "Code board target and pin references align with the wiring table and parts list.",
      });
    }
  }

  // 7. Catalogue facts: detect invented SKUs / prices
  if (hasParts && options.catalogueItems && options.catalogueItems.length > 0) {
    const bySku = new Map(
      options.catalogueItems.map((i) => [i.sku.trim().toUpperCase(), i])
    );
    let inventedSkuFound = false;
    for (const part of draft.parts) {
      if (part.sku) {
        const key = part.sku.trim().toUpperCase();
        const real = bySku.get(key);
        if (!real) {
          inventedSkuFound = true;
          checks.push({
            id: "invented_sku",
            label: "Catalogue SKU accuracy",
            status: "fail",
            partId: part.key,
            explanation: `SKU "${part.sku}" for "${part.name}" was not found in the real InnovativeyoU catalogue.`,
            fixHint: "Remove the unverified SKU and label the part 'Not sold by us' (or use an exact SKU returned by search_products).",
            autoFixable: true,
          });
        } else if (
          part.priceInr != null &&
          part.priceInr > 0 &&
          Math.abs(part.priceInr - real.priceInr) > 2
        ) {
          checks.push({
            id: "price_mismatch",
            label: "Catalogue price accuracy",
            status: "fail",
            partId: part.key,
            explanation: `Listed price ₹${part.priceInr} for "${part.name}" does not match real catalogue price ₹${real.priceInr}.`,
            fixHint: `Use exact catalogue price ₹${real.priceInr}.`,
            autoFixable: true,
          });
        }
      }
    }
    if (!inventedSkuFound) {
      checks.push({
        id: "catalogue_facts",
        label: "Catalogue SKU & price facts",
        status: "pass",
        explanation: "All cited SKUs match real catalogue records.",
      });
    }
  }

  // 8. Reuse existing deterministic compatibility engine when profiles are provided
  if (options.compatComponents && options.compatComponents.length >= 2) {
    const compat = evaluateCompatibility(options.compatComponents);
    for (const item of compat.checks) {
      if (item.verdict === "incompatible") {
        const alreadyReported = checks.some(
          (c) =>
            c.status === "fail" &&
            ((item.rule === "motor_driver_required" && c.id === "motor_direct_gpio") ||
              (item.rule === "logic_level" && c.id === "logic_level_mismatch"))
        );
        if (!alreadyReported) {
          checks.push({
            id: `compat_${item.rule}`,
            label: item.title,
            status: "fail",
            explanation: item.reason,
            fixHint: item.suggestedFix,
            autoFixable: true,
          });
        }
      } else if (item.verdict === "needs_checking" || item.verdict === "possible") {
        checks.push({
          id: `compat_${item.rule}`,
          label: item.title,
          status: "warn",
          explanation: item.reason,
          fixHint: item.suggestedFix,
        });
      }
    }
  }

  // 9. Format completeness (for Tier 2/3 and PDF guides)
  if (options.requirePdfCompleteness) {
    const missing: string[] = [];
    if (!hasParts) missing.push("parts list");
    if (draft.steps.length < 2) missing.push("step-by-step instructions");
    if (draft.testPlan.length === 0) missing.push("verification test plan");
    if (missing.length > 0) {
      checks.push({
        id: "completeness",
        label: "Format completeness",
        status: "fail",
        explanation: `Missing required section(s): ${missing.join(", ")}.`,
        fixHint: "Include all required sections before releasing the guide.",
        autoFixable: true,
      });
    } else {
      checks.push({
        id: "completeness",
        label: "Format completeness",
        status: "pass",
        explanation: "All required guide sections are present.",
      });
    }
  } else if (options.tier >= 2 && !draft.answerMarkdown.trim() && !hasParts && !hasWiring && !hasCode) {
    checks.push({
      id: "completeness",
      label: "Format completeness",
      status: "fail",
      explanation: "Draft response is empty.",
      fixHint: "Provide a complete answer with parts, wiring, or explanation.",
      autoFixable: true,
    });
  }

  // 10. Quality checks: power-path completeness, regulator headroom, unsupported claims, RC promises, balanced braces
  const powerPathRes = checkPowerPathCompleteness(draft);
  if (powerPathRes.check.status !== "skipped") {
    checks.push(powerPathRes.check);
  }
  checks.push(...checkRegulatorHeadroom(draft));
  checks.push(...checkUnsupportedClaims(draft));
  checks.push(...checkRcVehiclePromises(options.userPrompt, draft));
  if (hasCode) {
    const unbalanced = draft.code.filter((c) => {
      if (!/\b(cpp|c|ino|arduino|js|ts|javascript)\b/i.test(c.language)) return false;
      return !formatCodeForPdf(c.content).balancedBraces;
    });
    if (unbalanced.length > 0) {
      checks.push({
        id: "code_balanced_braces",
        label: "Code syntax check",
        status: "warn",
        explanation: `Unbalanced braces detected in ${unbalanced.map((u) => u.filename).join(", ")}. Review code blocks before compiling.`,
        fixHint: "Check matching { and } braces in setup(), loop(), and helper functions.",
      });
    }
  }

  return summariseReport(checks);
}
