import type { CatalogueItemFact } from "@/lib/review-board/deterministic-checks";
import type { StructuredDraft } from "@/lib/review-board/types";
import { resolvePinAlias } from "./pin-canonicaliser";
import { hydratePartsFromCatalogue } from "./catalogue-hygiene";
import { applyStandardCautions } from "./cautions";
import { checkPowerPathCompleteness, sanitizeUnsupportedClaims } from "@/lib/quality/checks";

const MCU_REGEX = /\b(esp32|esp8266|rp2040|pico|stm32|arduino|uno|nano|mega)\b/i;

/**
 * Programmatic auto-fixer run BEFORE deterministic checks and AI reviewers:
 * 1. Hydrates real catalogue SKUs/prices/availability (clears invented SKUs).
 * 2. Normalises unambiguous pin aliases (e.g. TB6612FNG IN1 -> AIN1, IN2 -> AIN2, PWM -> PWMA).
 * 3. Adds a deterministic common GND link if wiring has >= 2 rows and no GND connection.
 * 4. Inserts applicable standard cautions from the caution library.
 */
export function autoFixStructuredDraft(
  initialDraft: StructuredDraft,
  userPrompt: string,
  catalogueItems: CatalogueItemFact[] = []
): { draft: StructuredDraft; fixes: string[] } {
  const fixes: string[] = [];

  // 1. Catalogue hydration (never trust AI-typed SKUs or prices)
  const catRes = hydratePartsFromCatalogue(initialDraft.parts, catalogueItems);
  let draft: StructuredDraft = { ...initialDraft, parts: catRes.parts };
  fixes.push(...catRes.fixes);

  // 2. Unambiguous pin alias resolution
  const fixedWiring = draft.wiring.map((w) => {
    const fromPart = draft.parts.find((p) => p.key === w.from.part || p.name === w.from.part);
    const toPart = draft.parts.find((p) => p.key === w.to.part || p.name === w.to.part);
    const fromRes = resolvePinAlias(fromPart?.name ?? w.from.part, w.from.pin);
    const toRes = resolvePinAlias(toPart?.name ?? w.to.part, w.to.pin);
    if (fromRes.mappedFrom) {
      fixes.push(`FIXED: mapped ${fromRes.mappedFrom} → ${fromRes.pin} on ${fromPart?.name ?? w.from.part}`);
    }
    if (toRes.mappedFrom) {
      fixes.push(`FIXED: mapped ${toRes.mappedFrom} → ${toRes.pin} on ${toPart?.name ?? w.to.part}`);
    }
    return {
      ...w,
      from: { ...w.from, pin: fromRes.pin },
      to: { ...w.to, pin: toRes.pin },
    };
  });
  draft = { ...draft, wiring: fixedWiring };

  // 3. Auto-add common GND when unambiguously missing
  if (draft.wiring.length >= 2) {
    const hasGnd = draft.wiring.some(
      (w) => w.signal === "ground" || /\bgnd\b/i.test(w.from.pin) || /\bgnd\b/i.test(w.to.pin)
    );
    if (!hasGnd) {
      const mcuPart = draft.parts.find((p) => MCU_REGEX.test(`${p.name} ${p.role}`));
      const otherPart = draft.parts.find((p) => p.key !== mcuPart?.key);
      if (mcuPart && otherPart) {
        draft = {
          ...draft,
          wiring: [
            ...draft.wiring,
            {
              from: { part: mcuPart.name, pin: "GND" },
              to: { part: otherPart.name, pin: "GND" },
              signal: "ground",
              voltage: "0V",
              note: "Common ground reference (auto-added)",
            },
          ],
        };
        fixes.push(`FIXED: added common GND connection (${mcuPart.name} GND ↔ ${otherPart.name} GND)`);
      }
    }
  }

  // 3b. Auto-add unambiguous power supply link to MCU (e.g. L298N 5V / Buck OUT+ -> ESP32 VIN)
  if (draft.wiring.length >= 2) {
    const pp = checkPowerPathCompleteness(draft);
    if (
      pp.check.status === "fail" &&
      pp.missingMcuKey &&
      pp.supplyPartName &&
      pp.supplyPin
    ) {
      draft = {
        ...draft,
        wiring: [
          ...draft.wiring,
          {
            from: { part: pp.supplyPartName, pin: pp.supplyPin },
            to: { part: pp.missingMcuKey, pin: "VIN" },
            signal: "power",
            voltage: "5V",
            note: "Regulated 5V supply to controller (auto-added)",
          },
        ],
      };
      fixes.push(`FIXED: added power connection (${pp.supplyPartName} ${pp.supplyPin} → ${pp.missingMcuKey} VIN)`);
    }
  }

  // 4. Standard cautions
  const cautionRes = applyStandardCautions(draft, userPrompt);
  draft = cautionRes.draft;
  fixes.push(...cautionRes.fixes);

  // 5. Strip unsupported hardware claims (e.g. "optical isolation" on standard L298N modules)
  const answerSanitized = sanitizeUnsupportedClaims(draft.answerMarkdown);
  if (answerSanitized.removed.length > 0) {
    draft = { ...draft, answerMarkdown: answerSanitized.text };
    fixes.push(...answerSanitized.removed);
  }
  const updatedParts = draft.parts.map((p) => {
    if (/\bl298n\b/i.test(p.name) && /\boptic(al|ally)\s+isolat/i.test(p.role)) {
      fixes.push(`FIXED: corrected part description for ${p.name} (removed unsupported optical isolation claim)`);
      return { ...p, role: "Dual H-bridge Motor Driver" };
    }
    return p;
  });
  draft = { ...draft, parts: updatedParts };

  return { draft, fixes };
}
