import { describe, expect, it } from "vitest";
import { computeProjectTypeBadges } from "@/lib/kits/badges";
import { checkIpAndNaming } from "@/lib/kits/ip-guard";
import { evaluateKitCompliance } from "@/lib/kits/compliance";
import { createSearchEngine, runLocalSearch, type SearchIndexItem } from "@/lib/search/engine";
import type { Product } from "@/types/domain";

function makeKitItem(overrides: Partial<SearchIndexItem> & { id: string; name: string }): SearchIndexItem {
  return {
    entityId: overrides.id.replace("kit:", ""),
    type: "kit",
    slug: overrides.id.replace("kit:", ""),
    brand: "InnovativeyoU Kit",
    sku: "KIT-TEST",
    categorySlug: "kits",
    categoryName: "Complete Kits",
    tags: [],
    tagsText: (overrides.tags ?? []).join(" "),
    shortDescription: overrides.shortDescription ?? "Educational kit",
    pricePaise: 199900,
    mrpPaise: 229900,
    stockQty: 10,
    inStock: true,
    availability: "in_stock",
    imageUrl: null,
    ratingAvg: 4.8,
    ratingCount: 0,
    popularityScore: 1000,
    createdAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeProduct(overrides: Partial<Product> & { id: string; name: string }): Product {
  return {
    sku: overrides.id.toUpperCase(),
    slug: overrides.id,
    brand: "Generic",
    short_description: "Test part",
    description: "Test part",
    category_id: "sensors",
    price_paise: 10000,
    mrp_paise: 12000,
    gst_rate: 18,
    stock_qty: 10,
    is_active: true,
    tags: [],
    applications: [],
    ...overrides,
  };
}

describe("Kit Badges (Verified Specs Only)", () => {
  it("never awards badges or invents numbers when verified data is missing", () => {
    const kits = [
      { id: "kit:a", projectType: "drone", pricePaise: 0, availability: "coming_soon" as const },
      { id: "kit:b", projectType: "drone", pricePaise: 0, availability: "coming_soon" as const, weightG: 250, weightVerified: false },
    ];
    const { topPicks } = computeProjectTypeBadges(kits);
    expect(topPicks.find((p) => p.badge.key === "lightest")).toBeUndefined();
    expect(topPicks.find((p) => p.badge.key === "fastest")).toBeUndefined();
    expect(topPicks.find((p) => p.badge.key === "longest_runtime")).toBeUndefined();
    expect(topPicks.find((p) => p.badge.key === "most_powerful")).toBeUndefined();
  });

  it("awards lightest, fastest, longest_runtime, and most_powerful only from verified metrics", () => {
    const kits = [
      {
        id: "kit:micro",
        projectType: "drone",
        sizeClass: "micro",
        pricePaise: 450000,
        availability: "in_stock" as const,
        weightG: 110,
        weightVerified: true,
        verifiedMetrics: {
          topSpeedKmh: { value: 45, unit: "km/h", source: "bench" },
          flightTimeMin: { value: 6, unit: "min", source: "bench" },
        },
      },
      {
        id: "kit:race",
        projectType: "drone",
        sizeClass: "medium",
        pricePaise: 950000,
        availability: "in_stock" as const,
        weightG: 520,
        weightVerified: true,
        verifiedMetrics: {
          topSpeedKmh: { value: 120, unit: "km/h", source: "bench" },
          flightTimeMin: { value: 18, unit: "min", source: "bench" },
        },
      },
    ];
    const { topPicks } = computeProjectTypeBadges(kits);
    expect(topPicks.find((p) => p.badge.key === "lightest")?.kitId).toBe("kit:micro");
    expect(topPicks.find((p) => p.badge.key === "smallest")?.kitId).toBe("kit:micro");
    expect(topPicks.find((p) => p.badge.key === "fastest")?.kitId).toBe("kit:race");
    expect(topPicks.find((p) => p.badge.key === "longest_runtime")?.kitId).toBe("kit:race");
  });
});

describe("IP & Naming Guard + Internal Query Mapping", () => {
  it("blocks protected brand names and inspired-by phrasing", () => {
    expect(checkIpAndNaming({ name: "Batmobile RC Kit" }).passed).toBe(false);
    expect(checkIpAndNaming({ name: "F1 Ferrari Racer" }).passed).toBe(false);
    expect(checkIpAndNaming({ name: "DJI Mini Clone" }).passed).toBe(false);
    expect(checkIpAndNaming({ name: "Open-Wheel Racer", description: "Inspired by Formula 1" }).passed).toBe(false);
    expect(checkIpAndNaming({ name: "InnovativeyoU Formula-Style Open-Wheel Racer (Basic)" }).passed).toBe(true);
  });

  it("maps 'batmobile' and 'f1' internally to generic kits without printing protected names", () => {
    const items: SearchIndexItem[] = [
      makeKitItem({
        id: "kit:formula",
        name: "InnovativeyoU Formula-Style Open-Wheel Racer (Basic)",
        projectType: "rc-car",
        family: "formula-open-wheel",
        tags: ["rc-car", "formula-style", "open-wheel", "racer"],
      }),
      makeKitItem({
        id: "kit:armored",
        name: "InnovativeyoU Stealth Armored RC Car (Basic)",
        projectType: "rc-car",
        family: "stealth-armored-car",
        tags: ["rc-car", "stealth armored", "armored"],
      }),
    ];
    const engine = createSearchEngine(items);

    const f1Res = runLocalSearch(engine, items, "f1");
    expect(f1Res.kits.length).toBeGreaterThan(0);
    expect(f1Res.kits[0]!.name).not.toMatch(/f1|formula\s*1|ferrari/i);

    const batRes = runLocalSearch(engine, items, "batmobile");
    expect(batRes.kits.length).toBeGreaterThan(0);
    expect(batRes.kits[0]!.name).not.toMatch(/batman|batmobile/i);
  });
});

describe("India Compliance Gates", () => {
  it("blocks toy-risk, unverified lithium, assembled drone import, solar, wireless, and health claims", () => {
    const toyEval = evaluateKitCompliance({ name: "Kids Toy Car", intendedAgeMin: 8 }, []);
    expect(toyEval.canPublish).toBe(false);
    expect(toyEval.flags.isToyRisk).toBe(true);

    const lipoProd = makeProduct({
      id: "3s-lipo",
      name: "3S 2200mAh LiPo Battery",
      attributes: { battery_chemistry: "lipo" },
    });
    const lipoEval = evaluateKitCompliance({ name: "Drone Kit", intendedAgeMin: 14 }, [lipoProd]);
    expect(lipoEval.canPublish).toBe(false);
    expect(lipoEval.flags.lithiumUnverified).toBe(true);

    const droneImportEval = evaluateKitCompliance(
      { name: "Drone Kit", projectType: "drone", importForm: "assembled/CKD/SKD" },
      []
    );
    expect(droneImportEval.canPublish).toBe(false);
    expect(droneImportEval.flags.droneImportRestricted).toBe(true);

    const solarEval = evaluateKitCompliance({ name: "Solar Tracker", projectType: "solar" }, []);
    expect(solarEval.canPublish).toBe(false);
    expect(solarEval.flags.solarNeedsReview).toBe(true);

    const wirelessEval = evaluateKitCompliance(
      { name: "IoT Kit", connectivity: ["Wi-Fi"] },
      []
    );
    expect(wirelessEval.canPublish).toBe(false);
    expect(wirelessEval.flags.wirelessNeedsReview).toBe(true);

    const healthEval = evaluateKitCompliance(
      { name: "Heart Rate Diagnostic Monitor", projectType: "health", safetyNotes: "Handle carefully" },
      []
    );
    expect(healthEval.canPublish).toBe(false);
    expect(healthEval.flags.healthClaimRisk).toBe(true);
  });

  it("allows publishing clean wired educational kits with 14+ age", () => {
    const uno = makeProduct({ id: "arduino-uno-r3", name: "Arduino Uno R3" });
    const evalRes = evaluateKitCompliance(
      {
        name: "InnovativeyoU Arduino Starter Kit (Basic)",
        projectType: "starter",
        intendedAgeMin: 14,
        connectivity: ["none"],
      },
      [uno]
    );
    expect(evalRes.canPublish).toBe(true);
    expect(evalRes.complianceStatus).toBe("cleared");
  });
});

describe("Superlative Search Boosting", () => {
  it("boosts the verified badge holder when searching superlatives", () => {
    const items: SearchIndexItem[] = [
      makeKitItem({
        id: "kit:heavy-drone",
        name: "InnovativeyoU Heavy Drone",
        projectType: "drone",
        tags: ["drone"],
        weightG: 900,
        weightVerified: true,
        badges: [],
      }),
      makeKitItem({
        id: "kit:light-drone",
        name: "InnovativeyoU Micro Drone",
        projectType: "drone",
        tags: ["drone"],
        weightG: 95,
        weightVerified: true,
        badges: [{ key: "lightest", label: "Lightest", valueLabel: "95g verified", verified: true }],
      }),
    ];
    const engine = createSearchEngine(items);
    const res = runLocalSearch(engine, items, "lightest drone");
    expect(res.matchedSuperlativeBadge).toBe("lightest");
    expect(res.kits[0]?.id).toBe("kit:light-drone");
  });
});
