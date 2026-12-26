import { describe, it, expect } from "vitest";
import {
  usePartsListStore,
  buildPartsListCsv,
  buildPartsListText,
  encodeSharePayload,
  decodeSharePayload,
} from "@/stores/parts-list-store";

describe("parts-list store", () => {
  it("adds items, updates quantity, computes total strictly from user-entered prices", () => {
    const store = usePartsListStore.getState();
    store.clear();

    store.addItem({
      productId: "p1",
      slug: "esp32-devkit",
      name: "ESP32 DevKit V1",
      category: "Microcontrollers",
      specSummary: "3.3V logic, Wi-Fi/BT, 30-pin",
    });
    store.addItem({
      productId: "p2",
      slug: "hc-sr04",
      name: "HC-SR04 Ultrasonic",
      category: "Sensors",
      specSummary: "5V, 4-pin",
    });

    // No prices entered yet -> total is 0, pricedCount is 0
    expect(usePartsListStore.getState().getUserEnteredTotal()).toEqual({
      total: 0,
      pricedCount: 0,
      totalCount: 2,
    });

    store.updateQuantity("p1", 2);
    store.updateUserPrice("p1", 350);
    store.updateNotes("p1", "With CP2102");

    expect(usePartsListStore.getState().getUserEnteredTotal()).toEqual({
      total: 700,
      pricedCount: 1,
      totalCount: 2,
    });

    const items = usePartsListStore.getState().items;
    const csv = buildPartsListCsv(items);
    expect(csv).toContain("ESP32 DevKit V1");
    expect(csv).toContain("350.00");
    expect(csv).toContain("700.00");

    const text = buildPartsListText(items);
    expect(text).toContain("ESP32 DevKit V1 × 2");
    expect(text).toContain("700.00 INR");

    const encoded = encodeSharePayload(items);
    const decoded = decodeSharePayload(encoded);
    expect(decoded).toHaveLength(2);
    expect(decoded[0]?.name).toBe("ESP32 DevKit V1");
    expect(decoded[0]?.quantity).toBe(2);
    expect(decoded[0]?.userPriceInr).toBe(350);
  });

  it("merges guest items with server items without losing notes or user prices", () => {
    const store = usePartsListStore.getState();
    store.clear();
    store.addItem({
      productId: "p1",
      slug: "esp32",
      name: "ESP32",
      quantity: 3,
      notes: "local note",
      userPriceInr: 400,
    });
    const merged = store.mergeItems([
      {
        productId: "p1",
        slug: "esp32",
        name: "ESP32",
        quantity: 1,
        notes: "",
        userPriceInr: null,
        addedAt: new Date().toISOString(),
      },
      {
        productId: "p3",
        slug: "led",
        name: "5mm LED",
        quantity: 10,
        notes: "",
        userPriceInr: 2,
        addedAt: new Date().toISOString(),
      },
    ]);
    expect(merged).toHaveLength(2);
    const p1 = merged.find((i) => i.productId === "p1");
    expect(p1?.quantity).toBe(3);
    expect(p1?.notes).toBe("local note");
    expect(p1?.userPriceInr).toBe(400);
  });
});
