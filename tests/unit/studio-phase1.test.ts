import { describe, expect, it } from "vitest";
import {
  diffDesignSpecs,
  validateDesignSpec,
} from "@/lib/studio/spec-schema";
import {
  getLibraryKeySet,
  listLibraryKeys,
  STUDIO_PARTS_LIBRARY,
} from "@/lib/studio/parts";
import { STUDIO_CATALOG_SKU_MAP } from "@/lib/studio/parts/catalog-map";
import { SAMPLE_SPECS } from "@/lib/studio/samples";
import { resolveCatalogueMatchesFromProducts } from "@/lib/studio/parts/catalog-resolve";
import type { Product } from "@/types/domain";
import seedData from "../../data/products.seed.json";

describe("Studio Phase 1: Foundations, Spec Schema, Parts Library & Catalogue Map", () => {
  it("validates all 3 sample specs cleanly", () => {
    const knownKeys = getLibraryKeySet();
    for (const sample of SAMPLE_SPECS) {
      const result = validateDesignSpec(sample, knownKeys);
      expect(result.ok).toBe(true);
    }
  });

  it("rejects bad specs (duplicate ids, bad connections, out-of-range sizes, NaN)", () => {
    const knownKeys = getLibraryKeySet();
    const base = SAMPLE_SPECS[0]!;

    // Duplicate ID
    const dupId = {
      ...base,
      parts: [base.parts[0]!, { ...base.parts[1]!, id: base.parts[0]!.id }],
    };
    expect(validateDesignSpec(dupId, knownKeys).ok).toBe(false);

    // Dangling connection
    const badConn = {
      ...base,
      connections: [{ from: "nonexistent", to: base.parts[0]!.id, type: "wire", note: "" }],
    };
    expect(validateDesignSpec(badConn, knownKeys).ok).toBe(false);

    // Size > 2000 mm
    const hugePart = {
      ...base,
      parts: [{ ...base.parts[0]!, size: [5000, 4, 100] }],
    };
    expect(validateDesignSpec(hugePart, knownKeys).ok).toBe(false);

    // Size <= 0
    const zeroPart = {
      ...base,
      parts: [{ ...base.parts[0]!, size: [0, 4, 100] }],
    };
    expect(validateDesignSpec(zeroPart, knownKeys).ok).toBe(false);

    // Non-finite position
    const nanPos = {
      ...base,
      parts: [{ ...base.parts[0]!, position: [Number.NaN, 0, 0] }],
    };
    expect(validateDesignSpec(nanPos, knownKeys).ok).toBe(false);

    // Unknown libraryKey
    const unknownKey = {
      ...base,
      parts: [{ ...base.parts[0]!, libraryKey: "warp_drive_9000" }],
    };
    expect(validateDesignSpec(unknownKey, knownKeys).ok).toBe(false);

    // Too many parts (> 60)
    const tooMany = {
      ...base,
      connections: [],
      animations: [],
      parts: Array.from({ length: 61 }, (_, i) => ({
        ...base.parts[0]!,
        id: `p${i + 1}`,
      })),
    };
    expect(validateDesignSpec(tooMany, knownKeys).ok).toBe(false);
  });

  it("includes all 14 required electronics parts plus generic hardware & primitives", () => {
    const keys = new Set(listLibraryKeys());
    const required = [
      "arduino_uno",
      "arduino_nano",
      "esp32_devkit",
      "raspberry_pi_pico",
      "hc_sr04",
      "ir_obstacle",
      "mpu6050",
      "l298n",
      "sg90_servo",
      "n20_motor",
      "wheel",
      "cell_18650",
      "holder_18650",
      "breadboard",
      "chassis_plate",
      "standoff",
      "screw",
      "wire",
      "battery_box",
      "switch",
      "box",
      "cylinder",
      "sphere",
      "plate",
      "tube",
    ];
    for (const k of required) {
      expect(keys.has(k)).toBe(true);
    }
    expect(STUDIO_PARTS_LIBRARY.length).toBeGreaterThanOrEqual(20);
  });

  it("every mapped skuKey exists in real catalogue seed data (never invents SKUs)", () => {
    const rawList = Array.isArray(seedData)
      ? seedData
      : (seedData as { products?: Array<{ sku: string; slug: string }> }).products ?? [];
    const realSkus = new Set(rawList.map((p) => p.sku));

    for (const [libKey, mapping] of Object.entries(STUDIO_CATALOG_SKU_MAP)) {
      if (mapping === null) continue;
      expect(realSkus.has(mapping.skuKey), `Mapped SKU ${mapping.skuKey} for ${libKey} must exist`).toBe(true);
    }
  });

  it("resolves live catalogue matches and returns null for unmapped/missing parts", () => {
    const fixtures: Product[] = [
      {
        id: "prod-1",
        sku: "IYU-001",
        slug: "uno-r3-compatible-board-ch340",
        name: "Uno R3 compatible board",
        price_paise: 49900,
        mrp_paise: 59900,
        gst_rate: 18,
        stock_qty: 12,
        is_active: true,
        product_images: [],
      } as unknown as Product,
    ];

    const matches = resolveCatalogueMatchesFromProducts(fixtures, [
      "arduino_uno",
      "wheel",
      "chassis_plate",
    ]);
    expect(matches.get("arduino_uno")?.sku).toBe("IYU-001");
    expect(matches.get("arduino_uno")?.pricePaise).toBe(49900);
    expect(matches.get("wheel")).toBeNull();
    expect(matches.get("chassis_plate")).toBeNull();
  });

  it("computes plain-language diffs between spec versions", () => {
    const v1 = SAMPLE_SPECS[0]!;
    const v2 = {
      ...v1,
      parts: [
        { ...v1.parts[0]!, size: [240, 4, 120] as [number, number, number] },
        ...v1.parts.slice(1, -1),
        {
          id: "p_servo",
          libraryKey: "sg90_servo",
          sku: null,
          label: "Pan servo",
          role: "actuator" as const,
          size: [32, 28, 12] as [number, number, number],
          position: [85, 48, 0] as [number, number, number],
          rotation: [0, 0, 0] as [number, number, number],
          notes: "",
        },
      ],
    };

    const diff = diffDesignSpecs(v1, v2);
    expect(diff.added).toContain("Pan servo");
    expect(diff.removed).toContain("Right drive wheel");
    expect(diff.resized).toContain("Chassis plate");
    expect(diff.summaryLines.length).toBeGreaterThanOrEqual(3);
  });
});
