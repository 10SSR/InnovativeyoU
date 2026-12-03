import type { CartItem } from "@/stores/cart-store";

export interface KitGroupSummary {
  kitGroupId: string;
  kitId: string;
  kitName: string;
  kitImageUrl: string | null;
  discountPercent: number;
  discountApplied: boolean;
  discountInvalidReason: string | null;
  items: CartItem[];
  rawSubtotalPaise: number;
  discountedSubtotalPaise: number;
  savingsPaise: number;
}

export interface CartPricingSummary {
  kitGroups: KitGroupSummary[];
  standaloneItems: CartItem[];
  rawSubtotalPaise: number;
  kitSavingsPaise: number;
  subtotalPaise: number;
  includedGstPaise: number;
}

export function getCartLineKey(item: Pick<CartItem, "productId" | "kitGroupId">): string {
  return item.kitGroupId ? `${item.kitGroupId}:${item.productId}` : item.productId;
}

export function getLineEffectiveUnitPaise(
  item: CartItem,
  discountApplies: boolean
): number {
  if (!discountApplies || !item.kitDiscountPercent || item.kitDiscountPercent <= 0) {
    return item.pricePaise;
  }
  return Math.round(item.pricePaise * (1 - item.kitDiscountPercent / 100));
}

export function computeCartPricing(items: CartItem[]): CartPricingSummary {
  const groupMap = new Map<string, CartItem[]>();
  const standaloneItems: CartItem[] = [];

  for (const item of items) {
    if (item.kitGroupId && item.kitId) {
      const list = groupMap.get(item.kitGroupId) ?? [];
      list.push(item);
      groupMap.set(item.kitGroupId, list);
    } else {
      standaloneItems.push(item);
    }
  }

  const kitGroups: KitGroupSummary[] = [];
  let rawSubtotalPaise = 0;
  let subtotalPaise = 0;
  let includedGstPaise = 0;

  for (const [kitGroupId, groupItems] of groupMap.entries()) {
    const first = groupItems[0]!;
    const discountPercent = first.kitDiscountPercent ?? 0;
    const requiredIds = first.kitRequiredProductIds ?? [];
    const presentIds = new Set(groupItems.map((i) => i.productId));
    const missingRequired = requiredIds.filter((id) => !presentIds.has(id));
    const discountApplied = discountPercent > 0 && missingRequired.length === 0;
    const discountInvalidReason =
      discountPercent > 0 && missingRequired.length > 0
        ? "Required core part removed — kit discount no longer applies"
        : null;

    let groupRaw = 0;
    let groupDiscounted = 0;

    for (const item of groupItems) {
      const lineRaw = item.pricePaise * item.quantity;
      const unitEff = getLineEffectiveUnitPaise(item, discountApplied);
      const lineEff = unitEff * item.quantity;
      groupRaw += lineRaw;
      groupDiscounted += lineEff;
      includedGstPaise += lineEff - Math.round(lineEff / (1 + item.gstRate / 100));
    }

    rawSubtotalPaise += groupRaw;
    subtotalPaise += groupDiscounted;

    kitGroups.push({
      kitGroupId,
      kitId: first.kitId!,
      kitName: first.kitName ?? "Custom Kit",
      kitImageUrl: first.kitImageUrl ?? null,
      discountPercent,
      discountApplied,
      discountInvalidReason,
      items: groupItems,
      rawSubtotalPaise: groupRaw,
      discountedSubtotalPaise: groupDiscounted,
      savingsPaise: Math.max(0, groupRaw - groupDiscounted),
    });
  }

  for (const item of standaloneItems) {
    const lineTotal = item.pricePaise * item.quantity;
    rawSubtotalPaise += lineTotal;
    subtotalPaise += lineTotal;
    includedGstPaise += lineTotal - Math.round(lineTotal / (1 + item.gstRate / 100));
  }

  return {
    kitGroups,
    standaloneItems,
    rawSubtotalPaise,
    kitSavingsPaise: Math.max(0, rawSubtotalPaise - subtotalPaise),
    subtotalPaise,
    includedGstPaise,
  };
}

export interface MissingPartSuggestion {
  id: string;
  title: string;
  reason: string;
  searchQuery: string;
}

export function detectMissingPartsInCart(items: CartItem[]): MissingPartSuggestion[] {
  if (items.length === 0) return [];
  const names = items.map((i) => `${i.name} ${i.slug}`.toLowerCase());
  const has = (re: RegExp) => names.some((n) => re.test(n));

  const suggestions: MissingPartSuggestion[] = [];

  const hasMcu = has(/\b(arduino|esp32|esp8266|pico|stm32|nodemcu)\b/);
  const hasMotor = has(/\b(motor|bo-geared|n20|a2212|bldc)\b/);
  const hasBldc = has(/\b(a2212|bldc|brushless)\b/);
  const hasDriver = has(/\b(l298n|tb6612|a4988|esc|driver)\b/);
  const hasBattery = has(/\b(18650|lipo|battery)\b/);
  const hasCharger = has(/\b(tp4056|charger|bms)\b/);
  const hasJumper = has(/\b(jumper|dupont|wire)\b/);
  const hasBreadboard = has(/\b(breadboard)\b/);

  if (hasMotor && !hasDriver) {
    suggestions.push({
      id: "missing-driver",
      title: "Motor driver or ESC missing",
      reason: "DC and brushless motors cannot be powered directly from MCU GPIO pins.",
      searchQuery: hasBldc ? "30a esc" : "l298n motor driver",
    });
  }
  if ((hasMcu || hasMotor) && !hasBattery) {
    suggestions.push({
      id: "missing-power",
      title: "No battery or power source in cart",
      reason: "Add a 18650 Li-Ion or 3S LiPo battery if you plan to run this untethered.",
      searchQuery: hasBldc ? "3s lipo" : "18650",
    });
  }
  if (hasBattery && !hasCharger && !has(/\blipo\b/)) {
    suggestions.push({
      id: "missing-charger",
      title: "Li-Ion charger module missing",
      reason: "18650 cells need a TP4056 charger/protection board for safe USB recharging.",
      searchQuery: "tp4056",
    });
  }
  if (hasMcu && !hasJumper) {
    suggestions.push({
      id: "missing-wires",
      title: "Jumper wires not in cart",
      reason: "Most microcontroller builds need M-M / M-F Dupont jumper cables.",
      searchQuery: "jumper wire",
    });
  }
  if (hasMcu && !hasBreadboard && !has(/\bchassis\b/)) {
    suggestions.push({
      id: "missing-breadboard",
      title: "Solderless breadboard recommended",
      reason: "An 830-point breadboard lets you prototype without soldering.",
      searchQuery: "breadboard",
    });
  }

  return suggestions;
}

export function mergeGuestAndAccountCarts(
  guestItems: CartItem[],
  accountItems: CartItem[]
): CartItem[] {
  const map = new Map<string, CartItem>();
  for (const item of accountItems) {
    map.set(getCartLineKey(item), { ...item });
  }
  for (const item of guestItems) {
    const key = getCartLineKey(item);
    const existing = map.get(key);
    if (existing) {
      map.set(key, {
        ...existing,
        quantity: Math.min(existing.quantity + item.quantity, Math.max(1, existing.stockQty)),
      });
    } else {
      map.set(key, { ...item });
    }
  }
  return Array.from(map.values());
}
