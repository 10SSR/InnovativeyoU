import type { HazardItem, StructuredDraft } from "@/lib/review-board/types";

export interface StandardCaution {
  id: string;
  type: HazardItem["type"];
  text: string;
  appliesWhen: (allText: string, draft: StructuredDraft) => boolean;
}

const WHEELED_RC_REGEX = /\b(rc\s+car|rover|robot\s+car|chassis|wheels?|batmobile|tracked|r8|porsche|formula|f1)\b/i;
const PROP_REGEX = /\b(propeller|propellers|props|drone|quadcopter|fpv|hexacopter|multirotor)\b/i;

export const STANDARD_CAUTIONS: StandardCaution[] = [
  {
    id: "lipo_safety",
    type: "lipo_charging",
    text: "Use a proper LiPo/Li-ion charger or BMS module with overcharge/over-discharge protection, check polarity before powering, and never leave batteries charging unattended.",
    appliesWhen: (text, draft) =>
      /\b(lipo|li-po|li-ion|lithium|18650|21700)\b/i.test(text) ||
      draft.parts.some((p) => /\b(lipo|li-po|li-ion|lithium|18650|21700)\b/i.test(p.name)),
  },
  {
    id: "props_off",
    type: "rotating_parts",
    text: "Remove all propellers during bench and calibration tests, keep clear of spinning rotors, and configure a lost-signal failsafe.",
    appliesWhen: (text) =>
      PROP_REGEX.test(text) ||
      (/\besc\b/i.test(text) && /\b(brushless|bldc)\b/i.test(text) && !WHEELED_RC_REGEX.test(text)),
  },
  {
    id: "wheels_off_ground",
    type: "rotating_parts",
    text: "Place the chassis on a stand with wheels off the ground before running your first motor direction test.",
    appliesWhen: (text, draft) =>
      WHEELED_RC_REGEX.test(text) &&
      draft.parts.some((p) => /\b(motor|driver|tb6612|l298n|wheel)\b/i.test(`${p.name} ${p.role}`)),
  },
  {
    id: "common_ground",
    type: "other",
    text: "Verify a common ground (GND) connection between the controller, motor driver, and external power supply with power disconnected before first boot.",
    appliesWhen: (_text, draft) => draft.wiring.length >= 2,
  },
  {
    id: "mains_warning",
    type: "mains_voltage",
    text: "Mains AC voltage (110V–240V) is dangerous. Do not wire live AC directly — use a licensed electrician or a certified isolated power module.",
    appliesWhen: (text) => /\b(220\s*v|230\s*v|240\s*v|110\s*v|ac\s+mains|mains\s+voltage|wall\s+outlet)\b/i.test(text),
  },
];

/**
 * Deterministically appends any applicable standard cautions missing from draft.hazards
 * and returns a log of what was auto-inserted.
 */
export function applyStandardCautions(
  draft: StructuredDraft,
  userPrompt: string
): { draft: StructuredDraft; fixes: string[] } {
  const allText = [
    userPrompt,
    draft.answerMarkdown,
    ...draft.parts.map((p) => `${p.name} ${p.role}`),
    ...draft.hazards.map((h) => h.note),
  ].join(" ");

  const existing = new Set(draft.hazards.map((h) => h.note.toLowerCase()));
  const added: HazardItem[] = [];
  const fixes: string[] = [];

  for (const c of STANDARD_CAUTIONS) {
    if (!c.appliesWhen(allText, draft)) continue;
    const alreadyPresent =
      existing.has(c.text.toLowerCase()) ||
      (c.id === "props_off" && /\b(props?\s+off|remove\s+.*propellers?)\b/i.test(allText)) ||
      (c.id === "wheels_off_ground" && /\bwheels?\s+off\s+the\s+ground\b/i.test(allText));

    if (!alreadyPresent) {
      added.push({ type: c.type, note: c.text });
      fixes.push(`FIXED: added ${c.id.replace(/_/g, " ")} caution`);
    }
  }

  if (added.length === 0) return { draft, fixes: [] };
  return {
    draft: { ...draft, hazards: [...draft.hazards, ...added] },
    fixes,
  };
}
