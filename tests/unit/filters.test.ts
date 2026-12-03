import { describe, expect, it } from "vitest";
import type { SearchIndexItem } from "@/lib/search/engine";
import {
  DEFAULT_FILTERS,
  computeFacets,
  matchesFilters,
  parseFiltersFromParams,
  serializeFiltersToParams,
} from "@/lib/search/filters";

const items: SearchIndexItem[] = [
  {
    id: "product:esp32",
    entityId: "esp32",
    type: "product",
    slug: "esp32-devkit-v1",
    name: "ESP32 DevKit V1",
    brand: "Espressif",
    sku: "IYOU-MCU-002",
    categorySlug: "microcontrollers",
    categoryName: "Microcontrollers",
    tags: ["esp32", "wifi"],
    tagsText: "esp32 wifi",
    shortDescription: "3.3V Wi-Fi MCU",
    pricePaise: 42900,
    mrpPaise: 54900,
    stockQty: 60,
    inStock: true,
    imageUrl: null,
    ratingAvg: 4.8,
    ratingCount: 10,
    popularityScore: 900,
    createdAt: "2026-01-01",
    componentRole: "mcu",
    voltageMin: 4.75,
    voltageMax: 5.25,
    logicLevelV: 3.3,
    interfaces: ["WIFI", "I2C", "SPI"],
    electricalVerified: "verified",
    attributes: {
      efficiency_percent: 85,
      verification_status: "verified",
    },
  },
  {
    id: "product:hcsr04",
    entityId: "hcsr04",
    type: "product",
    slug: "hc-sr04-ultrasonic-sensor",
    name: "HC-SR04 Ultrasonic Sensor",
    brand: "Generic",
    sku: "IYOU-SEN-001",
    categorySlug: "sensors",
    categoryName: "Sensors",
    tags: ["ultrasonic"],
    tagsText: "ultrasonic",
    shortDescription: "5V ultrasonic sensor",
    pricePaise: 8900,
    mrpPaise: 12900,
    stockQty: 120,
    inStock: true,
    imageUrl: null,
    ratingAvg: 4.5,
    ratingCount: 5,
    popularityScore: 800,
    createdAt: "2026-01-01",
    componentRole: "sensor",
    voltageMin: 4.5,
    voltageMax: 5.5,
    logicLevelV: 5.0,
    interfaces: ["GPIO"],
    electricalVerified: "verified",
  },
  {
    id: "product:unverified-motor",
    entityId: "unverified-motor",
    type: "product",
    slug: "bo-geared-motor-150rpm",
    name: "BO Geared Motor",
    brand: "Generic",
    sku: "IYOU-MOT-001",
    categorySlug: "motors",
    categoryName: "Motors",
    tags: ["motor"],
    tagsText: "motor",
    shortDescription: "DC motor",
    pricePaise: 7900,
    mrpPaise: 11900,
    stockQty: 0,
    inStock: false,
    imageUrl: null,
    ratingAvg: 4.2,
    ratingCount: 3,
    popularityScore: 500,
    createdAt: "2026-01-01",
    componentRole: "motor",
    electricalVerified: "unverified",
    attributes: {
      efficiency_percent: 78,
      verification_status: "unverified",
    },
  },
];

describe("Filter Engine", () => {
  it("filters by price, stock, and computes accurate facet counts", () => {
    const facets = computeFacets(items, DEFAULT_FILTERS);
    expect(facets.inStockCount).toBe(2);
    expect(facets.brands.find((b) => b.value === "Espressif")?.count).toBe(1);

    const under200 = items.filter((i) =>
      matchesFilters(i, { ...DEFAULT_FILTERS, maxPricePaise: 20000 })
    );
    expect(under200.map((i) => i.slug)).toEqual(["hc-sr04-ultrasonic-sensor"]);
  });

  it("filters out 5V-only sensors when compatibleWith=esp32", () => {
    const compat = items.filter((i) =>
      matchesFilters(i, { ...DEFAULT_FILTERS, compatibleWith: "esp32" })
    );
    expect(compat.some((i) => i.slug === "hc-sr04-ultrasonic-sensor")).toBe(false);
    expect(compat.some((i) => i.slug === "esp32-devkit-v1")).toBe(true);
  });

  it("excludes unverified products from efficiency filters", () => {
    const eff = items.filter((i) =>
      matchesFilters(i, {
        ...DEFAULT_FILTERS,
        inStockOnly: false,
        minEfficiencyPercent: 70,
      })
    );
    expect(eff.map((i) => i.slug)).toEqual(["esp32-devkit-v1"]);
  });

  it("round-trips filter state to and from URLSearchParams", () => {
    const state = {
      ...DEFAULT_FILTERS,
      inStockOnly: false,
      brands: ["Espressif", "Bosch"],
      minPricePaise: 20000,
      compatibleWith: "esp32",
      verifiedOnly: true,
      sort: "price_asc" as const,
    };
    const sp = serializeFiltersToParams(state);
    const parsed = parseFiltersFromParams(sp);
    expect(parsed.inStockOnly).toBe(false);
    expect(parsed.brands).toEqual(["Espressif", "Bosch"]);
    expect(parsed.minPricePaise).toBe(20000);
    expect(parsed.compatibleWith).toBe("esp32");
    expect(parsed.verifiedOnly).toBe(true);
    expect(parsed.sort).toBe("price_asc");
  });
});
