import { describe, expect, it } from "vitest";
import { computeCartPricing, mergeGuestAndAccountCarts } from "@/lib/cart/kit-groups";
import type { CartItem } from "@/stores/cart-store";

const makeKitItems = (groupId = "grp-1"): CartItem[] => [
  {
    productId: "arduino-uno-r3",
    slug: "arduino-uno-r3",
    name: "Arduino Uno R3",
    sku: "IYOU-MCU-001",
    pricePaise: 50000,
    mrpPaise: 60000,
    gstRate: 18,
    imageUrl: null,
    stockQty: 10,
    quantity: 1,
    kitId: "arduino-beginner-kit",
    kitGroupId: groupId,
    kitName: "Arduino Beginner Kit",
    kitDiscountPercent: 10,
    kitIsRequired: true,
    kitRequiredProductIds: ["arduino-uno-r3", "hc-sr04-ultrasonic-sensor"],
  },
  {
    productId: "hc-sr04-ultrasonic-sensor",
    slug: "hc-sr04-ultrasonic-sensor",
    name: "HC-SR04 Ultrasonic Sensor",
    sku: "IYOU-SEN-001",
    pricePaise: 10000,
    mrpPaise: 12000,
    gstRate: 18,
    imageUrl: null,
    stockQty: 20,
    quantity: 1,
    kitId: "arduino-beginner-kit",
    kitGroupId: groupId,
    kitName: "Arduino Beginner Kit",
    kitDiscountPercent: 10,
    kitIsRequired: true,
    kitRequiredProductIds: ["arduino-uno-r3", "hc-sr04-ultrasonic-sensor"],
  },
];

describe("Kit Cart Grouping & Transparent Pricing", () => {
  it("applies proportional bundle discount when all required items are present", () => {
    const items = makeKitItems();
    const pricing = computeCartPricing(items);

    expect(pricing.kitGroups.length).toBe(1);
    expect(pricing.kitGroups[0]?.discountApplied).toBe(true);
    expect(pricing.kitGroups[0]?.discountInvalidReason).toBeNull();
    expect(pricing.rawSubtotalPaise).toBe(60000);
    expect(pricing.subtotalPaise).toBe(54000); // 10% off 50000 + 10% off 10000
    expect(pricing.kitSavingsPaise).toBe(6000);
  });

  it("removes kit discount transparently when a required item is removed", () => {
    const items = makeKitItems().slice(0, 1); // removed hc-sr04
    const pricing = computeCartPricing(items);

    expect(pricing.kitGroups[0]?.discountApplied).toBe(false);
    expect(pricing.kitGroups[0]?.discountInvalidReason).toContain("kit discount no longer applies");
    expect(pricing.subtotalPaise).toBe(50000);
    expect(pricing.kitSavingsPaise).toBe(0);
  });

  it("merges guest and account carts while preserving kit groups", () => {
    const guest = makeKitItems("grp-guest");
    const account = makeKitItems("grp-account");
    const merged = mergeGuestAndAccountCarts(guest, account);
    expect(merged.length).toBe(4);
  });
});
