import { checkIpAndNaming } from "@/lib/kits/ip-guard";

const PROHIBITED_CUSTOM_REGEX =
  /\b(weapon|firearm|gun\s+part|rifle|pistol|lower\s+receiver|upper\s+receiver|silencer|suppressor|bump\s+stock|gun\s+magazine|ammunition|explosive|detonator|bomb|taser|knuckle\s+duster|switchblade|bypass\s+safety|bypass\s+compliance|lockpick\s+gun)\b/i;

export interface ProhibitedCheckResult {
  flagged: boolean;
  reasons: string[];
}

/**
 * Deterministic rule gate for custom project requests:
 * checks weapons/harm/illegal items and the shared IP/trademark naming guard.
 */
export function checkProhibitedCustomRequest(fields: {
  title: string;
  description: string;
}): ProhibitedCheckResult {
  const reasons: string[] = [];
  const combined = `${fields.title} ${fields.description}`;

  const match = combined.match(PROHIBITED_CUSTOM_REGEX);
  if (match) {
    reasons.push(`Restricted item keyword detected ("${match[0]}").`);
  }

  const ip = checkIpAndNaming({
    name: fields.title,
    description: fields.description,
  });
  if (!ip.passed) {
    reasons.push(...ip.violations);
  }

  return {
    flagged: reasons.length > 0,
    reasons: Array.from(new Set(reasons)),
  };
}
