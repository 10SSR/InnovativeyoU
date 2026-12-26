import type { DraftWire } from "@/lib/review-board/types";

/**
 * Canonical alias tables derived from verified breakout pinouts.
 * Only unambiguous mappings are auto-applied.
 */
const VERIFIED_PIN_ALIASES: Record<string, Record<string, string>> = {
  tb6612: {
    IN1: "AIN1",
    IN2: "AIN2",
    PWM: "PWMA",
    ENA: "PWMA",
    ENB: "PWMB",
    VMOT: "VM",
    VDD: "VCC",
  },
  l298n: {
    "12V": "12V",
    "+12V": "12V",
    "+5V": "5V",
    VSS: "5V",
    VS: "12V",
  },
  esp32: {
    "3.3V": "3V3",
    "3V": "3V3",
    "5V": "VIN",
  },
};

export function resolvePinAlias(partName: string, rawPin: string): {
  pin: string;
  mappedFrom?: string;
} {
  const lower = partName.toLowerCase();
  const upperPin = rawPin.trim().toUpperCase().replace(/\s+/g, "");

  for (const [key, table] of Object.entries(VERIFIED_PIN_ALIASES)) {
    if (lower.includes(key)) {
      const mapped = table[upperPin];
      if (mapped && mapped !== upperPin) {
        return { pin: mapped, mappedFrom: rawPin };
      }
    }
  }

  // Normalise IO26 / GPIO 26 -> GPIO26
  const ioMatch = upperPin.match(/^(?:IO|GPIO)(\d{1,2})$/);
  if (ioMatch) {
    return { pin: `GPIO${ioMatch[1]}` };
  }

  return { pin: rawPin.trim() };
}

/**
 * Extracts canonical numeric pin identifier (e.g. GPIO26, IO26, D26, 26 -> "26").
 */
export function canonicalPinNumber(pin: string): string | null {
  const clean = pin.trim().toUpperCase().replace(/\s+/g, "");
  const m = clean.match(/^(?:GPIO|IO|GP|D|A)?(\d{1,2})$/);
  return m ? m[1]! : null;
}

/**
 * Resolves #define, const int, and constexpr int pin constants inside C/C++ code
 * so checkers compare real pin numbers instead of raw identifiers.
 */
export function resolveCodePinConstants(code: string): Map<string, string> {
  const map = new Map<string, string>();
  const constRe = /(?:const\s+int|constexpr\s+int|#define)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:=\s*|\s+)(\d{1,2})\b/g;
  let m: RegExpExecArray | null;
  while ((m = constRe.exec(code)) !== null) {
    map.set(m[1]!, m[2]!);
  }
  return map;
}

/**
 * Generates a deterministic C/C++ pin-definition block directly from the verified wiring table.
 * Program generates the numbers; AI only writes logic using these names.
 */
export function generatePinDefinesBlock(wiring: DraftWire[]): string {
  const lines: string[] = ["// --- Auto-generated pin definitions (from wiring table) ---"];
  const seen = new Set<string>();

  for (const w of wiring) {
    if (w.signal === "power" || w.signal === "ground") continue;
    const fromNum = canonicalPinNumber(w.from.pin);
    const toNum = canonicalPinNumber(w.to.pin);
    const num = fromNum ?? toNum;
    const nameRaw = fromNum ? w.to.pin : w.from.pin;
    if (!num) continue;

    const ident = `PIN_${nameRaw
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_|_$/g, "")}`;
    if (!ident || ident === "PIN_" || seen.has(ident)) continue;
    seen.add(ident);
    lines.push(`const int ${ident} = ${num};`);
  }

  return lines.length > 1 ? lines.join("\n") : "";
}
