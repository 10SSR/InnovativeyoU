import { describe, expect, it } from "vitest";
import { createSearchEngine, runLocalSearch, type SearchIndexItem } from "@/lib/search/engine";
import { sanitizeSearchQuery } from "@/lib/search/config";

const sampleItems: SearchIndexItem[] = [
  {
    id: "kit:drone-small-kit",
    entityId: "drone-small-kit",
    type: "kit",
    slug: "drone-small-kit",
    name: "Small Quadcopter Drone Kit",
    brand: "InnovativeyoU Kit",
    sku: "KIT-DRONE-SM",
    categorySlug: "kits",
    categoryName: "Complete Kits",
    tags: ["drone", "quadcopter", "bldc", "small"],
    tagsText: "drone quadcopter bldc small",
    shortDescription: "Complete small brushless drone kit with ESCs and propellers.",
    pricePaise: 499900,
    mrpPaise: 580000,
    stockQty: 10,
    inStock: true,
    imageUrl: null,
    ratingAvg: 4.9,
    ratingCount: 5,
    popularityScore: 1000,
    createdAt: "2026-01-01",
    sizeClass: "small",
    performanceTier: "standard",
    level: "intermediate",
  },
  {
    id: "product:arduino-uno-r3",
    entityId: "arduino-uno-r3",
    type: "product",
    slug: "arduino-uno-r3",
    name: "Arduino Uno R3 (ATmega328P DIP)",
    brand: "Arduino Compatible",
    sku: "IYOU-MCU-001",
    categorySlug: "microcontrollers",
    categoryName: "Microcontrollers",
    tags: ["arduino", "uno", "atmega328p", "5v"],
    tagsText: "arduino uno atmega328p 5v",
    shortDescription: "Classic 5V 16MHz microcontroller board.",
    pricePaise: 49900,
    mrpPaise: 64900,
    stockQty: 45,
    inStock: true,
    imageUrl: null,
    ratingAvg: 4.8,
    ratingCount: 12,
    popularityScore: 900,
    createdAt: "2026-01-01",
  },
  {
    id: "product:dht22",
    entityId: "dht22",
    type: "product",
    slug: "dht22-temp-humidity-sensor",
    name: "DHT22 Digital Temp & Humidity Sensor",
    brand: "Aosong",
    sku: "IYOU-SEN-003",
    categorySlug: "sensors",
    categoryName: "Sensors",
    tags: ["dht22", "temperature", "humidity"],
    tagsText: "dht22 temperature humidity",
    shortDescription: "High-accuracy temperature and humidity sensor.",
    pricePaise: 24900,
    mrpPaise: 32900,
    stockQty: 55,
    inStock: true,
    imageUrl: null,
    ratingAvg: 4.7,
    ratingCount: 8,
    popularityScore: 700,
    createdAt: "2026-01-01",
  },
  {
    id: "product:a2212-bldc",
    entityId: "a2212-bldc",
    type: "product",
    slug: "a2212-1000kv-bldc",
    name: "A2212 1000KV Brushless Outrunner Motor",
    brand: "Generic",
    sku: "IYOU-DRN-001",
    categorySlug: "drone-parts",
    categoryName: "Drone Parts",
    tags: ["a2212", "1000kv", "bldc", "drone"],
    tagsText: "a2212 1000kv bldc drone",
    shortDescription: "Classic 1000KV brushless motor for quadcopters.",
    pricePaise: 59900,
    mrpPaise: 74900,
    stockQty: 32,
    inStock: true,
    imageUrl: null,
    ratingAvg: 4.5,
    ratingCount: 4,
    popularityScore: 600,
    createdAt: "2026-01-01",
  },
  {
    id: "product:bo-motor",
    entityId: "bo-motor",
    type: "product",
    slug: "bo-geared-motor-150rpm",
    name: "BO Geared DC Motor 150 RPM",
    brand: "Generic",
    sku: "IYOU-MOT-001",
    categorySlug: "motors",
    categoryName: "Motors",
    tags: ["bo motor", "dc motor", "geared motor", "robot"],
    tagsText: "bo motor dc motor geared motor robot",
    shortDescription: "Lightweight plastic-geared 3-12V DC motor for small robotics.",
    pricePaise: 7900,
    mrpPaise: 11900,
    stockQty: 140,
    inStock: true,
    imageUrl: null,
    ratingAvg: 4.6,
    ratingCount: 15,
    popularityScore: 850,
    createdAt: "2026-01-01",
  },
];

describe("Search Engine Core", () => {
  const engine = createSearchEngine(sampleItems);

  it("matches prefix-only on 1-2 character queries without fuzzy noise", () => {
    const res = runLocalSearch(engine, sampleItems, "b");
    expect(res.products.some((p) => p.slug === "bo-geared-motor-150rpm")).toBe(true);
    expect(res.products.some((p) => p.slug === "dht22-temp-humidity-sensor")).toBe(false);
  });

  it("returns matching kits and components for 'drone'", () => {
    const res = runLocalSearch(engine, sampleItems, "drone");
    expect(res.kits.length).toBeGreaterThan(0);
    expect(res.kits[0]?.slug).toBe("drone-small-kit");
    expect(res.products.some((p) => p.slug === "a2212-1000kv-bldc")).toBe(true);
  });

  it("handles typos like 'arduno uno' on 3+ char queries", () => {
    const res = runLocalSearch(engine, sampleItems, "arduno uno");
    expect(res.products[0]?.slug).toBe("arduino-uno-r3");
  });

  it("maps intent queries like 'motor for small robot' to relevant motors", () => {
    const res = runLocalSearch(engine, sampleItems, "motor for small robot");
    expect(res.products.some((p) => p.slug === "bo-geared-motor-150rpm")).toBe(true);
    expect(res.matchedIntentLabel).toBeTruthy();
  });

  it("sanitizes and caps query length to 100 chars", () => {
    const long = "a".repeat(150);
    expect(sanitizeSearchQuery(long).length).toBe(100);
  });
});
