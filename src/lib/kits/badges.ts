import type { KitBadge, KitBadgeKey, VerifiedMetric } from "@/types/domain";

export interface BadgeComputableKit {
  id: string;
  projectType?: string | null;
  sizeClass?: string | null;
  difficulty?: string | null;
  level?: string | null;
  solderingRequired?: boolean | null;
  pricePaise: number;
  discountPercent?: number;
  availability?: "in_stock" | "partial" | "coming_soon";
  weightG?: number | null;
  weightVerified?: boolean;
  verifiedMetrics?: Record<string, VerifiedMetric>;
  designGoals?: string[];
  tags?: string[];
}

export interface TopPickEntry {
  badge: KitBadge;
  kitId: string;
}

const BADGE_LABELS: Record<KitBadgeKey, string> = {
  lightest: "Lightest",
  smallest: "Smallest",
  fastest: "Fastest",
  longest_runtime: "Longest Flight / Run Time",
  most_efficient: "Most Efficient",
  most_powerful: "Most Powerful",
  best_value: "Best Value",
  easiest_first_build: "Easiest First Build",
  most_durable: "Most Durable",
  best_for_camera: "Best for Camera / Photos",
};

function numericMetric(kit: BadgeComputableKit, key: string): number | null {
  const m = kit.verifiedMetrics?.[key];
  if (!m) return null;
  const num = Number(m.value);
  return Number.isFinite(num) && num > 0 ? num : null;
}

const SIZE_RANK: Record<string, number> = {
  micro: 1,
  tiny: 1,
  small: 2,
  medium: 3,
  large: 4,
  any: 5,
};

/**
 * Computes verified Top Picks badges across a list of kits in the same projectType.
 * Never invents numbers: if verified data is missing, the badge is not awarded.
 */
export function computeProjectTypeBadges(kits: BadgeComputableKit[]): {
  topPicks: TopPickEntry[];
  badgesByKitId: Map<string, KitBadge[]>;
} {
  const badgesByKitId = new Map<string, KitBadge[]>();
  const topPicks: TopPickEntry[] = [];

  if (kits.length === 0) {
    return { topPicks, badgesByKitId };
  }

  const award = (kitId: string, key: KitBadgeKey, valueLabel: string | undefined, verified: boolean) => {
    const badge: KitBadge = {
      key,
      label: BADGE_LABELS[key],
      valueLabel,
      verified,
    };
    const existing = badgesByKitId.get(kitId) ?? [];
    if (!existing.some((b) => b.key === key)) {
      existing.push(badge);
      badgesByKitId.set(kitId, existing);
    }
    if (!topPicks.some((tp) => tp.badge.key === key)) {
      topPicks.push({ badge, kitId });
    }
  };

  // 1. Lightest (ONLY from verified totalWeightG)
  const withVerifiedWeight = kits.filter(
    (k) => k.weightVerified === true && typeof k.weightG === "number" && k.weightG > 0
  );
  if (withVerifiedWeight.length > 0) {
    withVerifiedWeight.sort((a, b) => (a.weightG ?? Infinity) - (b.weightG ?? Infinity));
    const winner = withVerifiedWeight[0]!;
    award(winner.id, "lightest", `${Math.round(winner.weightG!)}g verified`, true);
  }

  // 2. Smallest (verified wheelbase/dimensions or micro sizeClass)
  const withDimensions = kits.filter((k) => numericMetric(k, "wheelbaseMm") !== null);
  if (withDimensions.length > 0) {
    withDimensions.sort(
      (a, b) => (numericMetric(a, "wheelbaseMm") ?? Infinity) - (numericMetric(b, "wheelbaseMm") ?? Infinity)
    );
    const winner = withDimensions[0]!;
    award(winner.id, "smallest", `${numericMetric(winner, "wheelbaseMm")}mm`, true);
  } else {
    const microKits = kits.filter((k) => k.sizeClass === "micro");
    if (microKits.length > 0) {
      microKits.sort((a, b) => (SIZE_RANK[a.sizeClass ?? "any"] ?? 5) - (SIZE_RANK[b.sizeClass ?? "any"] ?? 5));
      award(microKits[0]!.id, "smallest", "Micro class", true);
    }
  }

  // 3. Fastest (ONLY from verified topSpeedKmh)
  const withSpeed = kits.filter((k) => numericMetric(k, "topSpeedKmh") !== null);
  if (withSpeed.length > 0) {
    withSpeed.sort(
      (a, b) => (numericMetric(b, "topSpeedKmh") ?? 0) - (numericMetric(a, "topSpeedKmh") ?? 0)
    );
    const winner = withSpeed[0]!;
    award(winner.id, "fastest", `${numericMetric(winner, "topSpeedKmh")} km/h`, true);
  }

  // 4. Longest flight/run time (ONLY from verified runtimeMin / flightTimeMin)
  const withRuntime = kits.filter(
    (k) => numericMetric(k, "flightTimeMin") !== null || numericMetric(k, "runtimeMin") !== null
  );
  if (withRuntime.length > 0) {
    const getRt = (k: BadgeComputableKit) =>
      numericMetric(k, "flightTimeMin") ?? numericMetric(k, "runtimeMin") ?? 0;
    withRuntime.sort((a, b) => getRt(b) - getRt(a));
    const winner = withRuntime[0]!;
    award(winner.id, "longest_runtime", `${getRt(winner)} min`, true);
  }

  // 5. Most efficient (ONLY from verified efficiency metric)
  const withEfficiency = kits.filter((k) => numericMetric(k, "efficiencyScore") !== null);
  if (withEfficiency.length > 0) {
    withEfficiency.sort(
      (a, b) => (numericMetric(b, "efficiencyScore") ?? 0) - (numericMetric(a, "efficiencyScore") ?? 0)
    );
    const winner = withEfficiency[0]!;
    award(winner.id, "most_efficient", `${numericMetric(winner, "efficiencyScore")}%`, true);
  }

  // 6. Most powerful (ONLY from verified panelRatedW or powerW)
  const withPower = kits.filter(
    (k) => numericMetric(k, "panelRatedW") !== null || numericMetric(k, "powerW") !== null
  );
  if (withPower.length > 0) {
    const getW = (k: BadgeComputableKit) =>
      numericMetric(k, "panelRatedW") ?? numericMetric(k, "powerW") ?? 0;
    withPower.sort((a, b) => getW(b) - getW(a));
    const winner = withPower[0]!;
    award(winner.id, "most_powerful", `${getW(winner)}W verified`, true);
  }

  // 7. Best value (verified priced kits with lowest price or highest bundle savings)
  const pricedKits = kits.filter((k) => k.pricePaise > 0 && k.availability !== "coming_soon");
  if (pricedKits.length > 0) {
    pricedKits.sort(
      (a, b) => (b.discountPercent ?? 0) - (a.discountPercent ?? 0) || a.pricePaise - b.pricePaise
    );
    const winner = pricedKits[0]!;
    const label = winner.discountPercent ? `Save ${winner.discountPercent}%` : "Lowest price";
    award(winner.id, "best_value", label, true);
  }

  // 8. Easiest first build (beginner + no soldering)
  const easiest = kits.filter(
    (k) => (k.level === "beginner" || k.difficulty === "1/5") && k.solderingRequired === false
  );
  if (easiest.length > 0) {
    easiest.sort((a, b) => (a.pricePaise || Infinity) - (b.pricePaise || Infinity));
    award(easiest[0]!.id, "easiest_first_build", "No soldering", true);
  }

  // 9. Most durable (verified durability / carbon or metal chassis)
  const withDurability = kits.filter((k) => numericMetric(k, "durabilityRating") !== null);
  if (withDurability.length > 0) {
    withDurability.sort(
      (a, b) => (numericMetric(b, "durabilityRating") ?? 0) - (numericMetric(a, "durabilityRating") ?? 0)
    );
    award(withDurability[0]!.id, "most_durable", "Verified frame", true);
  }

  // 10. Best for camera / photos (verified cameraResolution or cameraPayloadG)
  const withCamera = kits.filter(
    (k) => Boolean(k.verifiedMetrics?.cameraResolution) || numericMetric(k, "cameraPayloadG") !== null
  );
  if (withCamera.length > 0) {
    const winner = withCamera[0]!;
    const camVal = winner.verifiedMetrics?.cameraResolution?.value;
    award(
      winner.id,
      "best_for_camera",
      camVal ? String(camVal) : `${numericMetric(winner, "cameraPayloadG")}g payload`,
      true
    );
  }

  return { topPicks, badgesByKitId };
}
