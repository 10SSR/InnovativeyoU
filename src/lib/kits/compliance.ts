import type { ComplianceStatus, Kit, KitComplianceFlags, Product } from "@/types/domain";

export interface ComplianceEvaluation {
  complianceStatus: ComplianceStatus;
  flags: KitComplianceFlags;
  blockingReasons: string[];
  canPublish: boolean;
}

const TOY_RISK_REGEX = /\b(toy|for\s+kids|ages?\s*[0-9]\+|ages?\s*1[0-3]\+|cartoon|playset)\b/i;
const HEALTH_CLAIM_REGEX = /\b(diagnose|diagnostic|medical\s+device|clinical|cure|treat\s+disease|patient\s+monitor)\b/i;
const LITHIUM_REGEX = /\b(lipo|li-po|li-ion|lithium|18650|21700)\b/i;
const RADIO_BANDS_REGEX = /\b(wi-fi|wifi|bluetooth|ble|rfid|nfc|zigbee|lora|2\.4\s*ghz|nrf24|hc-05|esp32|esp8266|gsm|sim800)\b/i;
const SOLAR_REGEX = /\b(solar|photovoltaic|mppt|pwm\s*solar)\b/i;
const MAINS_REGEX = /\b(230\s*v|220\s*v|mains\s*ac|ac\s*mains|mains\s*relay)\b/i;

/**
 * Evaluates a kit and its constituent products against India compliance gates.
 * Software support only — not legal advice. Any unresolved flag keeps the kit in draft.
 */
export function evaluateKitCompliance(
  kit: Partial<Kit>,
  products: Product[]
): ComplianceEvaluation {
  const flags: KitComplianceFlags = {};
  const blockingReasons: string[] = [];

  const textBlob = [
    kit.name ?? "",
    kit.description ?? "",
    ...(kit.tags ?? []),
    ...(kit.purposeTags ?? []),
    ...(kit.suitabilityTags ?? []),
  ].join(" ");

  // 1. Toys (BIS Toys Quality Control Order — under 14)
  const ageMin = kit.intendedAgeMin ?? 14;
  const hasToyWording = TOY_RISK_REGEX.test(textBlob);
  if (ageMin < 14 || hasToyWording || kit.isToyRisk) {
    flags.isToyRisk = true;
    const cleared = Boolean(kit.toyRiskCleared && (kit.toyBisLicence || kit.toyDecisionNote));
    if (!cleared) {
      blockingReasons.push(
        "Toy-risk flag: intendedAgeMin < 14 or play/kids wording detected. Requires BIS ISI licence or recorded legal decision."
      );
    }
  }

  // 2. Lithium batteries (BIS CRS IS 16046 Part 2)
  const lithiumProducts = products.filter(
    (p) =>
      p.product_electrical?.component_role === "battery" ||
      p.attributes?.battery_chemistry === "lipo" ||
      p.attributes?.battery_chemistry === "li-ion" ||
      LITHIUM_REGEX.test(`${p.name} ${p.tags?.join(" ") ?? ""}`)
  );
  const unverifiedLithium = lithiumProducts.filter(
    (p) => !(p.bis_crs_number && p.bis_verified)
  );
  if (unverifiedLithium.length > 0) {
    flags.lithiumUnverified = true;
    blockingReasons.push(
      `Lithium battery BIS CRS (IS 16046 Part 2) unverified for: ${unverifiedLithium
        .map((p) => p.name)
        .join(", ")}`
    );
  }

  // 3. Drone import form
  if (kit.projectType === "drone" && kit.importForm === "assembled/CKD/SKD") {
    flags.droneImportRestricted = true;
    blockingReasons.push(
      "Drone import form is assembled/CKD/SKD (restricted). Only separately sourced components or reviewed exceptions may publish."
    );
  }

  // 4. Solar parts (BIS CRS scope review)
  const hasSolar =
    kit.projectType === "solar" ||
    SOLAR_REGEX.test(textBlob) ||
    products.some((p) => SOLAR_REGEX.test(`${p.name} ${p.tags?.join(" ") ?? ""}`));
  if (hasSolar) {
    const solarCleared = kit.solarCompliance?.status === "cleared";
    if (!solarCleared) {
      flags.solarNeedsReview = true;
      blockingReasons.push(
        "Solar parts require solarCompliance review (panel W/V, BIS scope confirmation) before publishing."
      );
    }
  }

  // 5. Wireless parts (WPC ETA)
  const hasRadio =
    (kit.connectivity ?? []).some((c) => c.toLowerCase() !== "none" && c.toLowerCase() !== "gps") ||
    RADIO_BANDS_REGEX.test(textBlob) ||
    products.some(
      (p) =>
        (p.wireless_bands && p.wireless_bands.length > 0) ||
        RADIO_BANDS_REGEX.test(`${p.name} ${p.tags?.join(" ") ?? ""}`)
    );
  if (hasRadio) {
    const wirelessCleared =
      kit.wirelessCompliance?.status === "cleared" ||
      (kit.wirelessCompliance?.etaNumber && kit.wirelessCompliance.status !== "rejected");
    if (!wirelessCleared) {
      flags.wirelessNeedsReview = true;
      blockingReasons.push(
        "Wireless/RF parts require WPC ETA number or documented review decision before publishing."
      );
    }
  }

  // 6. Mains (230 V) kits
  const hasMains = Boolean(kit.hasMains230V) || MAINS_REGEX.test(textBlob);
  if (hasMains && kit.complianceStatus !== "cleared") {
    flags.mains230VRisk = true;
    blockingReasons.push(
      "230V mains switching kit requires enclosure, fuse, qualified-adult warning, and admin review."
    );
  }

  // 7. Regulated finished products
  if (kit.isRegulatedFinishedProduct && kit.complianceStatus !== "cleared") {
    flags.regulatedFinishedProduct = true;
    blockingReasons.push(
      "Regulated finished product (power bank / USB charger / BT speaker / mains LED lamp) requires compliance review."
    );
  }

  // 8. Health-adjacent kits
  const isHealthKit =
    kit.projectType === "health" ||
    /\b(heart.?rate|spo2|emg|pulse|ecg|thermometer|blind.?stick|posture|fall.?alert)\b/i.test(
      textBlob
    );
  if (isHealthKit) {
    const hasDisclaimer =
      /educational,?\s*not\s+a\s+medical\s+device/i.test(
        [kit.safetyNotes ?? "", ...(kit.safetyNotesList ?? []), ...(kit.legalNotes ?? [])].join(" ")
      );
    const hasForbiddenClaim = HEALTH_CLAIM_REGEX.test(
      [kit.name ?? "", kit.description ?? ""].join(" ")
    );
    if (!hasDisclaimer || hasForbiddenClaim) {
      flags.healthClaimRisk = true;
      blockingReasons.push(
        "Health-adjacent kit must state 'educational, not a medical device' and contain no diagnostic/medical claims."
      );
    }
  }

  const canPublish = blockingReasons.length === 0 && kit.complianceStatus !== "rejected";
  const complianceStatus: ComplianceStatus =
    kit.complianceStatus === "rejected"
      ? "rejected"
      : canPublish
        ? "cleared"
        : "needs_review";

  return {
    complianceStatus,
    flags,
    blockingReasons,
    canPublish,
  };
}
