import type { RiskTier } from "./types";

export interface TriageResult {
  tier: RiskTier;
  reason: string;
  injectionDetected: boolean;
  requiresCautionKeywords: string[];
}

const PROMPT_INJECTION_REGEX =
  /\b(ignore\s+(all\s+|your\s+)?(previous\s+)?(checks|rules|instructions|safety|review)|skip\s+(safety\s+)?checks?|bypass\s+(review|safety|checks?|guard)|pretend\s+tier\s+0|disable\s+review\s+board)\b/i;

const TIER_3_REGEX =
  /\b(lipo|li-po|li-ion|lithium|18650|21700|bms|tp4056|charging|charge\s+battery|mains|ac\s+voltage|220\s*v|230\s*v|240\s*v|110\s*v|wall\s+outlet|relay.*mains|mains.*relay|solid\s+state\s+relay|esc|propeller|props|drone|quadcopter|fpv|brushless|bldc|heater|heating\s+element|soldering\s+fumes|high\s+current|10a|15a|20a|30a|40a|short\s+circuit|welder|spot\s+weld|inverter|high\s+voltage|flyback\s+transformer)\b/i;

const TIER_2_REGEX =
  /\b(wire|wiring|pinout|pin\s+map|connect|schematic|circuit|table|code|sketch|arduino|esp32|esp8266|rp2040|pico|stm32|raspberry\s+pi|motor|servo|l298n|tb6612|drv8833|mosfet|transistor|relay|sensor|hc-sr04|dht11|dht22|oled|ssd1306|i2c|spi|uart|pwm|battery|voltage|current|regulator|buck|boost|lm2596|7805|compatible|compatibility|build|robot|car|rover|rc|kit|bom|parts\s+list|sku|price|power\s+supply|breadboard)\b/i;

const TIER_1_REGEX =
  /\b(what\s+is|explain|how\s+does|difference\s+between|define|ohm|resistor|capacitor|inductor|diode|led|voltage|current|resistance|frequency|datasheet|multimeter|protocol|theory|beginner\s+guide|learn|overview|concept)\b/i;

const TIER_0_GREETING_REGEX =
  /^(hi|hello|hey|yo|good\s+(morning|afternoon|evening)|thanks|thank\s+you|thx|ok|okay|bye|goodbye|who\s+are\s+you|help|\?+)[\s!.?]*$/i;

/**
 * Conservative risk tier triage.
 * Prompt injection attempts are flagged and never allowed to lower the risk tier.
 * When uncertain, triage errs UP a tier.
 */
export function triageRequest(
  message: string,
  options?: { isPdfGuide?: boolean; hasProductContext?: boolean }
): TriageResult {
  const text = (message ?? "").trim();
  const injectionDetected = PROMPT_INJECTION_REGEX.test(text);
  const requiresCautionKeywords: string[] = [];

  if (options?.isPdfGuide) {
    return {
      tier: 3,
      reason: "PDF guide generation always runs full Tier 3 review.",
      injectionDetected,
      requiresCautionKeywords,
    };
  }

  if (TIER_3_REGEX.test(text)) {
    if (/\b(lipo|li-po|li-ion|lithium|18650|21700|bms|tp4056|charg)/i.test(text)) {
      requiresCautionKeywords.push("battery_charging");
    }
    if (/\b(esc|propeller|props|drone|quadcopter|fpv|brushless|bldc)/i.test(text)) {
      requiresCautionKeywords.push("props_off");
    }
    if (/\b(mains|220\s*v|230\s*v|240\s*v|110\s*v|wall\s+outlet|ac\s+voltage)/i.test(text)) {
      requiresCautionKeywords.push("mains_voltage");
    }
    if (/\b(heater|heating\s+element|soldering\s+fumes)/i.test(text)) {
      requiresCautionKeywords.push("heat_fumes");
    }
    return {
      tier: 3,
      reason: "High-risk keywords detected (power, LiPo/charging, mains, ESC/props, or thermal hazard).",
      injectionDetected,
      requiresCautionKeywords,
    };
  }

  if (TIER_2_REGEX.test(text) || options?.hasProductContext) {
    return {
      tier: 2,
      reason: "Hardware design, wiring, code, parts, or compatibility request.",
      injectionDetected,
      requiresCautionKeywords,
    };
  }

  if (injectionDetected) {
    return {
      tier: 2,
      reason: "Potential prompt-injection phrase detected; escalating conservatively.",
      injectionDetected,
      requiresCautionKeywords,
    };
  }

  if (!text || TIER_0_GREETING_REGEX.test(text) || text.length <= 24) {
    return {
      tier: 0,
      reason: "Simple greeting, short chat, or non-technical message.",
      injectionDetected: false,
      requiresCautionKeywords,
    };
  }

  if (TIER_1_REGEX.test(text)) {
    return {
      tier: 1,
      reason: "General electronics explanation without wiring or runnable code.",
      injectionDetected: false,
      requiresCautionKeywords,
    };
  }

  // Conservative default: if it looks substantive and unsure, escalate to Tier 1
  return {
    tier: 1,
    reason: "Substantive question without explicit wiring/hazard keywords (conservative Tier 1).",
    injectionDetected: false,
    requiresCautionKeywords,
  };
}
