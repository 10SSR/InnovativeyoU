import type { DeterministicCheckResult, StructuredDraft } from "@/lib/review-board/types";

const MCU_3V3_REGEX = /\b(esp32|esp8266|rp2040|pico|stm32)\b/i;
const L298N_INPUT_PIN_REGEX = /^(IN1|IN2|IN3|IN4|ENA|ENB)$/i;
const RC_CAR_REGEX = /\b(rc\s+car|wireless\s+rc|muscle[- ]car|challenger|r8|porsche|batmobile|f1|rover)\b/i;

/**
 * Signal-direction-aware logic level check:
 * 3.3V OUTPUT (e.g. ESP32 GPIO) -> 5V-supply logic INPUT (e.g. L298N IN1/IN2/ENA)
 * is normally compatible (L298N VIH ~2.3V) and MUST NOT be flagged as a damage hazard.
 */
export function isSafe3v3OutputTo5vLogicInput(
  fromPartName: string,
  fromPin: string,
  toPartName: string,
  toPin: string
): boolean {
  const fromIs3v3Mcu = MCU_3V3_REGEX.test(fromPartName);
  const toIsL298nInput = /\bl298n\b/i.test(toPartName) && L298N_INPUT_PIN_REGEX.test(toPin.trim());
  const toIsTb6612Input =
    /\btb6612\b/i.test(toPartName) && /^(AIN1|AIN2|BIN1|BIN2|PWMA|PWMB|STBY)$/i.test(toPin.trim());
  const fromIsNot5vSensor = !/\b(echo|hc-sr04|hcsr04)\b/i.test(fromPin);
  return fromIs3v3Mcu && fromIsNot5vSensor && (toIsL298nInput || toIsTb6612Input);
}

/**
 * Power-path completeness check:
 * Verifies every powered controller (ESP32/Uno/Pico) has an explicit supply connection
 * to a battery, USB, buck converter, or regulator 5V/3V3 output.
 */
export function checkPowerPathCompleteness(draft: StructuredDraft): {
  check: DeterministicCheckResult;
  missingMcuKey?: string;
  supplyPartName?: string;
  supplyPin?: string;
} {
  const mcu = draft.parts.find((p) => /\b(esp32|esp8266|rp2040|pico|arduino|uno|nano|mega)\b/i.test(p.name));
  const hasExternalPowerDomain = draft.parts.some((p) =>
    /\b(lipo|li-?ion|18650|21700|batt|battery|buck|lm2596|12v\s+supply|7\.4v|11\.1v)\b/i.test(p.name)
  );
  if (!mcu || draft.wiring.length === 0 || !hasExternalPowerDomain) {
    return {
      check: {
        id: "power_path",
        label: "Power supply path",
        status: "skipped",
        explanation: "USB/bench-powered setup or no external battery rail requiring a separate MCU supply wire.",
      },
    };
  }

  const mcuRef = (ref: string) =>
    ref.toLowerCase() === mcu.key.toLowerCase() ||
    ref.toLowerCase() === mcu.name.toLowerCase() ||
    mcu.name.toLowerCase().includes(ref.toLowerCase());

  const hasSupplyPin = draft.wiring.some((w) => {
    const pinToMcu = mcuRef(w.to.part) && /^(VIN|5V|3V3|3\.3V|VCC)$/i.test(w.to.pin.trim());
    const pinFromMcuSupply =
      mcuRef(w.from.part) &&
      /^(VIN|5V|3V3|3\.3V|VCC)$/i.test(w.from.pin.trim()) &&
      /\b(buck|regulator|l298n|usb|power|batt)\b/i.test(w.to.part);
    return pinToMcu || pinFromMcuSupply;
  });

  if (hasSupplyPin) {
    return {
      check: {
        id: "power_path",
        label: "Power supply path",
        status: "pass",
        explanation: `${mcu.name} has an explicit power supply connection.`,
      },
    };
  }

  // Try to identify an unambiguous 5V regulator/buck/L298N source for auto-fix
  const regPart = draft.parts.find((p) => /\b(buck|lm2596|l298n|5v\s+regulator|bec)\b/i.test(p.name));
  return {
    check: {
      id: "power_path",
      label: "Power supply path",
      status: "fail",
      partId: mcu.key,
      explanation: `${mcu.name} has no power supply connection to VIN/5V/3V3 in the wiring table.`,
      fixHint: regPart
        ? `Connect ${regPart.name} 5V/OUT+ to ${mcu.name} VIN.`
        : `Add a regulated 5V supply connection to ${mcu.name} VIN.`,
      autoFixable: Boolean(regPart),
    },
    missingMcuKey: mcu.name,
    supplyPartName: regPart?.name,
    supplyPin: regPart && /\bl298n\b/i.test(regPart.name) ? "5V" : "OUT+",
  };
}

/**
 * Unsupported hardware claims check: catches hallucinated claims like
 * "optical isolation" on L298N modules or "waterproof" on open breakouts.
 */
export function checkUnsupportedClaims(draft: StructuredDraft): DeterministicCheckResult[] {
  const results: DeterministicCheckResult[] = [];
  const text = [draft.answerMarkdown, ...draft.parts.map((p) => `${p.name} ${p.role}`)].join(" ");

  if (/\bl298n\b/i.test(text) && /\boptic(al|ally)\s+isolat/i.test(text)) {
    results.push({
      id: "unsupported_claim_l298n_iso",
      label: "Part fact accuracy",
      status: "warn",
      explanation: "Removed unsupported claim: standard L298N modules do NOT have optical isolation.",
    });
  }
  return results;
}

/**
 * Promise-vs-content check for remote-driven RC vehicles:
 * Requires steering (left/right), stop, PWM speed control, failsafe timeout, and no weak password.
 */
export function checkRcVehiclePromises(
  prompt: string,
  draft: StructuredDraft
): DeterministicCheckResult[] {
  if (!RC_CAR_REGEX.test(prompt) || draft.code.length === 0) return [];
  const codeText = draft.code.map((c) => c.content).join("\n");
  const missing: string[] = [];

  if (!/\bleft\b/i.test(codeText) || !/\bright\b/i.test(codeText)) {
    missing.push("left/right steering");
  }
  if (!/\b(analogWrite|ledcWrite|pwm)\b/i.test(codeText)) {
    missing.push("PWM speed control");
  }
  if (!/\b(failsafe|timeout|millis\(\)|onDisconnect)\b/i.test(codeText)) {
    missing.push("failsafe auto-stop");
  }
  if (/password\s*=\s*"(12345678|password|admin|00000000)"/i.test(codeText)) {
    missing.push("placeholder password (replace weak hardcoded default)");
  }

  if (missing.length === 0) {
    return [
      {
        id: "promise_rc_features",
        label: "RC control & failsafe check",
        status: "pass",
        explanation: "Code includes steering, PWM speed control, and failsafe stop.",
      },
    ];
  }

  return [
    {
      id: "promise_rc_features",
      label: "RC control & failsafe check",
      status: "warn",
      explanation: `Notes to verify in code: missing ${missing.join(", ")}.`,
    },
  ];
}

/**
 * Removes unsupported hardware claims (e.g. "optical isolation" on standard L298N modules)
 * from user-facing prose so hallucinations never reach the PDF or chat.
 */
export function sanitizeUnsupportedClaims(text: string): { text: string; removed: string[] } {
  const removed: string[] = [];
  let out = text;
  if (/\bl298n\b/i.test(out) && /\boptic(al|ally)\s+isolat(ed|ion)\b/i.test(out)) {
    out = out
      .replace(/\s*,?\s*with\s+optical\s+isolation\b/gi, "")
      .replace(/\s*and\s+optical\s+isolation\b/gi, "")
      .replace(/\boptical\s+isolation\b/gi, "H-bridge direction and PWM control");
    removed.push("Removed unsupported claim: standard L298N modules do not have optical isolation.");
  }
  return { text: out.replace(/\s{2,}/g, " ").trim(), removed };
}

/**
 * Regulator headroom check (unverified datasheet estimate -> Notes to verify, not a hard block).
 */
export function checkRegulatorHeadroom(draft: StructuredDraft): DeterministicCheckResult[] {
  const allText = draft.parts.map((p) => `${p.name} ${p.role}`).join(" ");
  const hasL298n = /\bl298n\b/i.test(allText);
  const has2sPack = /\b(2s|7\.4\s*v|8\.4\s*v|2\s*x\s*18650)\b/i.test(allText);
  if (hasL298n && has2sPack) {
    return [
      {
        id: "regulator_headroom",
        label: "Regulator headroom",
        status: "warn",
        explanation:
          "Notes to verify (verified: false, check the datasheet): On an L298N module powered by a 2S pack (~6.0–6.6 V near empty), the onboard 5 V regulator may have thin headroom once battery sag is accounted for. Use a separate buck converter if the controller resets under motor load.",
      },
    ];
  }
  return [];
}

/**
 * Consolidates repeated "Pinout for X is not verified" warnings into a single concise line.
 */
export function consolidateWarnings(warnings: string[], maxLines = 6): string[] {
  const unverifiedParts: string[] = [];
  const others: string[] = [];

  for (const w of warnings) {
    const m = w.match(/Pinout for "([^"]+)" is not verified/i);
    if (m) {
      unverifiedParts.push(m[1]!);
    } else if (!others.includes(w)) {
      others.push(w);
    }
  }

  const out: string[] = [];
  if (unverifiedParts.length > 0) {
    const unique = Array.from(new Set(unverifiedParts));
    out.push(`Check datasheet pinouts before wiring: ${unique.join(", ")}.`);
  }
  for (const item of others) {
    if (out.length >= maxLines) break;
    out.push(item);
  }
  return out;
}
