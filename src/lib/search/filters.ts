import type { SearchIndexItem } from "./engine";

export type FilterSort =
  | "relevance"
  | "price_asc"
  | "price_desc"
  | "popularity"
  | "newest"
  | "rating";

export interface FilterState {
  categorySlug?: string;
  inStockOnly: boolean;
  minPricePaise?: number;
  maxPricePaise?: number;
  brands: string[];
  minRating?: number;
  onSaleOnly: boolean;
  freeShippingOnly: boolean;
  fastDeliveryOnly: boolean;
  compatibleWith?: string; // "arduino-uno" | "esp32" | "pico-w" | "arduino-nano" | "esp8266"
  sizeClasses: string[];
  minWeightG?: number;
  maxWeightG?: number;
  // Phase 2 filters
  voltages: string[]; // "3.3" | "5" | "12"
  logicLevels: string[]; // "3.3" | "5"
  interfaces: string[]; // "I2C" | "SPI" | "UART" | "PWM" | "ADC" | "WIFI" | "BLE"
  beginnerFriendlyOnly: boolean;
  noSolderingOnly: boolean;
  breadboardFriendlyOnly: boolean;
  projectTypes: string[];
  experienceLevels: string[];
  motorTypes: string[];
  librarySupport: string[];
  connectorTypes: string[];
  hasDatasheetOnly: boolean;
  hasCodeExampleOnly: boolean;
  hasTutorialOnly: boolean;
  powerSources: string[];
  lowPowerOnly: boolean;
  authenticity?: "original" | "clone" | "all";
  // Phase 3 filters
  verifiedOnly: boolean;
  minEfficiencyPercent?: number;
  minKv?: number;
  maxKv?: number;
  minCapacityMah?: number;
  courseTags: string[];
  // Kit-specific filters
  performanceTiers: string[];
  ageRanges: string[];
  sort: FilterSort;
}

export const DEFAULT_FILTERS: FilterState = {
  inStockOnly: true,
  brands: [],
  onSaleOnly: false,
  freeShippingOnly: false,
  fastDeliveryOnly: false,
  sizeClasses: [],
  voltages: [],
  logicLevels: [],
  interfaces: [],
  beginnerFriendlyOnly: false,
  noSolderingOnly: false,
  breadboardFriendlyOnly: false,
  projectTypes: [],
  experienceLevels: [],
  motorTypes: [],
  librarySupport: [],
  connectorTypes: [],
  hasDatasheetOnly: false,
  hasCodeExampleOnly: false,
  hasTutorialOnly: false,
  powerSources: [],
  lowPowerOnly: false,
  verifiedOnly: false,
  courseTags: [],
  performanceTiers: [],
  ageRanges: [],
  sort: "relevance",
};

export const PRICE_PRESETS = [
  { id: "under-200", label: "Under ₹200", minPaise: 0, maxPaise: 20000 },
  { id: "200-500", label: "₹200 – ₹500", minPaise: 20000, maxPaise: 50000 },
  { id: "500-1000", label: "₹500 – ₹1,000", minPaise: 50000, maxPaise: 100000 },
  { id: "1000-2000", label: "₹1,000 – ₹2,000", minPaise: 100000, maxPaise: 200000 },
  { id: "2000-plus", label: "₹2,000+", minPaise: 200000, maxPaise: undefined },
] as const;

export const COMPAT_BOARDS = [
  { id: "arduino-uno", label: "Arduino Uno (5V)", logicV: 5.0 },
  { id: "esp32", label: "ESP32 (3.3V)", logicV: 3.3 },
  { id: "pico-w", label: "Raspberry Pi Pico W (3.3V)", logicV: 3.3 },
  { id: "arduino-nano", label: "Arduino Nano (5V)", logicV: 5.0 },
  { id: "esp8266", label: "ESP8266 NodeMCU (3.3V)", logicV: 3.3 },
] as const;

export function isItemCompatibleWithBoard(item: SearchIndexItem, boardId: string): boolean {
  const board = COMPAT_BOARDS.find((b) => b.id === boardId);
  if (!board) return true;

  // Passive / wires / chassis / tools are generally compatible
  if (
    item.categorySlug === "wires-connectors" ||
    item.categorySlug === "robotics-mechanical" ||
    item.categorySlug === "tools-soldering" ||
    item.categorySlug === "pcb-prototyping"
  ) {
    return true;
  }

  // If kit, check level/tags
  if (item.type === "kit") {
    return item.tags.some((t) => t.toLowerCase().includes(boardId.split("-")[0]!));
  }

  // Motors & batteries work via drivers/regulators
  if (item.componentRole === "motor" || item.componentRole === "battery" || item.componentRole === "power_supply") {
    return true;
  }

  // Logic level check
  if (item.logicLevelV !== null && item.logicLevelV !== undefined) {
    if (board.logicV === 3.3) {
      // 3.3V board can safely talk to 3.3V logic, or 5V only if item has wide range (3.3-5V)
      if (item.logicLevelV === 3.3) return true;
      if (
        item.voltageMin !== null &&
        item.voltageMin !== undefined &&
        item.voltageMin <= 3.3
      ) {
        return true;
      }
      return false;
    }
    if (board.logicV === 5.0) {
      // 5V board can talk to 5V logic, or 3.3V if item tolerates 5V
      if (item.logicLevelV === 5.0) return true;
      if (
        item.voltageMax !== null &&
        item.voltageMax !== undefined &&
        item.voltageMax >= 5.0
      ) {
        return true;
      }
      return false;
    }
  }

  // Fallback to voltage range
  if (
    item.voltageMin !== null &&
    item.voltageMin !== undefined &&
    item.voltageMax !== null &&
    item.voltageMax !== undefined
  ) {
    return board.logicV >= item.voltageMin && board.logicV <= item.voltageMax;
  }

  return false;
}

export function matchesFilters(
  item: SearchIndexItem,
  f: FilterState,
  skipKey?: keyof FilterState
): boolean {
  if (skipKey !== "categorySlug" && f.categorySlug && item.categorySlug !== f.categorySlug) {
    return false;
  }
  if (skipKey !== "inStockOnly" && f.inStockOnly && !item.inStock) {
    return false;
  }
  if (skipKey !== "minPricePaise" && f.minPricePaise !== undefined && item.pricePaise < f.minPricePaise) {
    return false;
  }
  if (skipKey !== "maxPricePaise" && f.maxPricePaise !== undefined && item.pricePaise > f.maxPricePaise) {
    return false;
  }
  if (skipKey !== "brands" && f.brands.length > 0 && !f.brands.includes(item.brand)) {
    return false;
  }
  if (skipKey !== "minRating" && f.minRating !== undefined && item.ratingAvg < f.minRating) {
    return false;
  }
  if (skipKey !== "onSaleOnly" && f.onSaleOnly && item.mrpPaise <= item.pricePaise) {
    return false;
  }
  if (
    skipKey !== "freeShippingOnly" &&
    f.freeShippingOnly &&
    !item.attributes?.free_shipping &&
    item.pricePaise < 99900
  ) {
    return false;
  }
  if (skipKey !== "fastDeliveryOnly" && f.fastDeliveryOnly && !item.attributes?.fast_delivery) {
    return false;
  }
  if (
    skipKey !== "compatibleWith" &&
    f.compatibleWith &&
    !isItemCompatibleWithBoard(item, f.compatibleWith)
  ) {
    return false;
  }
  if (skipKey !== "sizeClasses" && f.sizeClasses.length > 0) {
    const sc = item.sizeClass ?? item.attributes?.size_class ?? "any";
    if (!f.sizeClasses.includes(sc)) return false;
  }
  if (skipKey !== "minWeightG" && f.minWeightG !== undefined) {
    const w = item.weightG ?? item.attributes?.weight_g;
    if (w === null || w === undefined || w < f.minWeightG) return false;
  }
  if (skipKey !== "maxWeightG" && f.maxWeightG !== undefined) {
    const w = item.weightG ?? item.attributes?.weight_g;
    if (w === null || w === undefined || w > f.maxWeightG) return false;
  }

  // Phase 2 filters
  if (skipKey !== "voltages" && f.voltages.length > 0) {
    const ok = f.voltages.some((vStr) => {
      const v = Number(vStr);
      if (Number.isNaN(v)) return false;
      const inRange =
        item.voltageMin !== null &&
        item.voltageMin !== undefined &&
        item.voltageMax !== null &&
        item.voltageMax !== undefined &&
        v >= item.voltageMin &&
        v <= item.voltageMax;
      return inRange || item.logicLevelV === v;
    });
    if (!ok) return false;
  }
  if (skipKey !== "interfaces" && f.interfaces.length > 0) {
    const itemIfaces = (item.interfaces ?? []).map((x) => x.toUpperCase());
    if (!f.interfaces.some((req) => itemIfaces.includes(req.toUpperCase()))) return false;
  }
  if (skipKey !== "beginnerFriendlyOnly" && f.beginnerFriendlyOnly) {
    if (!item.attributes?.beginner_friendly && item.level !== "beginner") return false;
  }
  if (skipKey !== "noSolderingOnly" && f.noSolderingOnly) {
    if (item.solderingRequired === true || item.attributes?.soldering_required === true) {
      return false;
    }
    if (item.attributes?.soldering_required === undefined && item.solderingRequired === undefined) {
      return false;
    }
  }
  if (skipKey !== "breadboardFriendlyOnly" && f.breadboardFriendlyOnly) {
    if (!item.attributes?.breadboard_friendly) return false;
  }
  if (skipKey !== "projectTypes" && f.projectTypes.length > 0) {
    const pts = item.attributes?.project_types ?? (item.projectType ? [item.projectType] : []);
    if (!f.projectTypes.some((p) => pts.includes(p))) return false;
  }
  if (skipKey !== "experienceLevels" && f.experienceLevels.length > 0) {
    const lvl = item.level ?? item.attributes?.experience_level;
    if (!lvl || !f.experienceLevels.includes(lvl)) return false;
  }
  if (skipKey !== "motorTypes" && f.motorTypes.length > 0) {
    const mt = item.attributes?.motor_type;
    if (!mt || !f.motorTypes.includes(mt)) return false;
  }
  if (skipKey !== "librarySupport" && f.librarySupport.length > 0) {
    const libs = item.attributes?.library_support ?? [];
    if (!f.librarySupport.some((l) => libs.includes(l))) return false;
  }
  if (skipKey !== "connectorTypes" && f.connectorTypes.length > 0) {
    const conn = item.attributes?.connector_type;
    if (!conn || !f.connectorTypes.includes(conn)) return false;
  }
  if (skipKey !== "hasTutorialOnly" && f.hasTutorialOnly) {
    if (!item.hasTutorial && !item.attributes?.has_tutorial) return false;
  }
  if (skipKey !== "hasDatasheetOnly" && f.hasDatasheetOnly && !item.attributes?.has_datasheet) {
    return false;
  }
  if (skipKey !== "hasCodeExampleOnly" && f.hasCodeExampleOnly && !item.attributes?.has_code_example) {
    return false;
  }
  if (skipKey !== "powerSources" && f.powerSources.length > 0) {
    const ps = item.attributes?.power_source ?? [];
    if (!f.powerSources.some((p) => ps.includes(p))) return false;
  }
  if (skipKey !== "lowPowerOnly" && f.lowPowerOnly && !item.attributes?.low_power) {
    return false;
  }
  if (skipKey !== "authenticity" && f.authenticity && f.authenticity !== "all") {
    if (f.authenticity === "original" && item.attributes?.is_original !== true) return false;
    if (f.authenticity === "clone" && item.attributes?.is_original !== false) return false;
  }

  // Phase 3: Verified efficiency & technical filters (NEVER include unverified!)
  if (skipKey !== "verifiedOnly" && f.verifiedOnly) {
    const isVerified =
      item.electricalVerified === "verified" ||
      item.attributes?.verification_status === "verified";
    if (!isVerified) return false;
  }
  if (skipKey !== "minEfficiencyPercent" && f.minEfficiencyPercent !== undefined) {
    if (item.attributes?.verification_status !== "verified") return false;
    const eff = item.attributes?.efficiency_percent;
    if (eff === null || eff === undefined || eff < f.minEfficiencyPercent) return false;
  }
  if (skipKey !== "minKv" && f.minKv !== undefined) {
    const kv = item.attributes?.kv_rating;
    if (kv === null || kv === undefined || kv < f.minKv) return false;
  }
  if (skipKey !== "maxKv" && f.maxKv !== undefined) {
    const kv = item.attributes?.kv_rating;
    if (kv === null || kv === undefined || kv > f.maxKv) return false;
  }
  if (skipKey !== "minCapacityMah" && f.minCapacityMah !== undefined) {
    const cap = item.attributes?.capacity_mah;
    if (cap === null || cap === undefined || cap < f.minCapacityMah) return false;
  }
  if (skipKey !== "courseTags" && f.courseTags.length > 0) {
    const tags = item.attributes?.course_tags ?? [];
    if (!f.courseTags.some((t) => tags.includes(t))) return false;
  }

  // Kit-specific filters
  if (skipKey !== "performanceTiers" && f.performanceTiers.length > 0) {
    if (!item.performanceTier || !f.performanceTiers.includes(item.performanceTier)) return false;
  }
  if (skipKey !== "ageRanges" && f.ageRanges.length > 0) {
    if (!item.ageRange || !f.ageRanges.includes(item.ageRange)) return false;
  }

  return true;
}

export function sortItems(items: SearchIndexItem[], sort: FilterSort): SearchIndexItem[] {
  const copy = items.slice();
  switch (sort) {
    case "price_asc":
      return copy.sort((a, b) => a.pricePaise - b.pricePaise);
    case "price_desc":
      return copy.sort((a, b) => b.pricePaise - a.pricePaise);
    case "popularity":
      return copy.sort((a, b) => b.popularityScore - a.popularityScore);
    case "newest":
      return copy.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    case "rating":
      return copy.sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount);
    case "relevance":
    default:
      return copy.sort(
        (a, b) =>
          Number(b.inStock) - Number(a.inStock) ||
          b.popularityScore - a.popularityScore
      );
  }
}

export interface FacetOption {
  value: string;
  label: string;
  count: number;
}

export interface ComputedFacets {
  brands: FacetOption[];
  sizeClasses: FacetOption[];
  compatBoards: FacetOption[];
  voltages: FacetOption[];
  interfaces: FacetOption[];
  projectTypes: FacetOption[];
  experienceLevels: FacetOption[];
  motorTypes: FacetOption[];
  connectorTypes: FacetOption[];
  librarySupport: FacetOption[];
  powerSources: FacetOption[];
  priceBounds: { minPaise: number; maxPaise: number };
  inStockCount: number;
  onSaleCount: number;
  beginnerCount: number;
  noSolderingCount: number;
  tutorialCount: number;
  verifiedCount: number;
}

export function computeFacets(
  baseItems: SearchIndexItem[],
  filters: FilterState
): ComputedFacets {
  const countBy = (
    skipKey: keyof FilterState,
    extractor: (item: SearchIndexItem) => string[]
  ): Map<string, number> => {
    const map = new Map<string, number>();
    for (const item of baseItems) {
      if (!matchesFilters(item, filters, skipKey)) continue;
      for (const val of extractor(item)) {
        if (!val) continue;
        map.set(val, (map.get(val) ?? 0) + 1);
      }
    }
    return map;
  };

  const allBrands = Array.from(new Set(baseItems.map((i) => i.brand).filter(Boolean))).sort();
  const brandCounts = countBy("brands", (i) => [i.brand]);

  const sizeList = ["micro", "small", "medium", "large", "tiny", "mini", "any"];
  const sizeCounts = countBy("sizeClasses", (i) => {
    const sc = i.sizeClass ?? i.attributes?.size_class;
    return sc ? [sc] : [];
  });

  const compatBoards: FacetOption[] = COMPAT_BOARDS.map((b) => ({
    value: b.id,
    label: b.label,
    count: baseItems.filter(
      (i) => matchesFilters(i, filters, "compatibleWith") && isItemCompatibleWithBoard(i, b.id)
    ).length,
  }));

  const voltageList = ["3.3", "5", "12"];
  const voltages: FacetOption[] = voltageList.map((vStr) => {
    const v = Number(vStr);
    const count = baseItems.filter((i) => {
      if (!matchesFilters(i, filters, "voltages")) return false;
      const inRange =
        i.voltageMin !== null &&
        i.voltageMin !== undefined &&
        i.voltageMax !== null &&
        i.voltageMax !== undefined &&
        v >= i.voltageMin &&
        v <= i.voltageMax;
      return inRange || i.logicLevelV === v;
    }).length;
    return { value: vStr, label: `${vStr}V`, count };
  });

  const ifaceList = ["I2C", "SPI", "UART", "PWM", "ADC", "GPIO", "WIFI", "BLE"];
  const ifaceCounts = countBy("interfaces", (i) => (i.interfaces ?? []).map((x) => x.toUpperCase()));

  const ptSet = Array.from(
    new Set(
      baseItems.flatMap((i) => i.attributes?.project_types ?? (i.projectType ? [i.projectType] : []))
    )
  ).sort();
  const ptCounts = countBy("projectTypes", (i) =>
    i.attributes?.project_types ?? (i.projectType ? [i.projectType] : [])
  );

  const lvlList = ["beginner", "intermediate", "advanced"];
  const lvlCounts = countBy("experienceLevels", (i) => {
    const l = i.level ?? i.attributes?.experience_level;
    return l ? [l] : [];
  });

  const mtList = ["brushed", "brushless", "servo", "stepper"];
  const mtCounts = countBy("motorTypes", (i) =>
    i.attributes?.motor_type ? [i.attributes.motor_type] : []
  );

  const connSet = Array.from(
    new Set(baseItems.map((i) => i.attributes?.connector_type).filter((x): x is string => Boolean(x)))
  ).sort();
  const connCounts = countBy("connectorTypes", (i) =>
    i.attributes?.connector_type ? [i.attributes.connector_type] : []
  );

  const libSet = Array.from(
    new Set(baseItems.flatMap((i) => i.attributes?.library_support ?? []))
  ).sort();
  const libCounts = countBy("librarySupport", (i) => i.attributes?.library_support ?? []);

  const psSet = Array.from(
    new Set(baseItems.flatMap((i) => i.attributes?.power_source ?? []))
  ).sort();
  const psCounts = countBy("powerSources", (i) => i.attributes?.power_source ?? []);

  const prices = baseItems.map((i) => i.pricePaise);
  const priceBounds = {
    minPaise: prices.length > 0 ? Math.min(...prices) : 0,
    maxPaise: prices.length > 0 ? Math.max(...prices) : 500000,
  };

  return {
    brands: allBrands.map((b) => ({ value: b, label: b, count: brandCounts.get(b) ?? 0 })),
    sizeClasses: sizeList
      .filter((s) => baseItems.some((i) => (i.sizeClass ?? i.attributes?.size_class) === s))
      .map((s) => ({ value: s, label: s, count: sizeCounts.get(s) ?? 0 })),
    compatBoards,
    voltages,
    interfaces: ifaceList.map((ifc) => ({
      value: ifc,
      label: ifc,
      count: ifaceCounts.get(ifc) ?? 0,
    })),
    projectTypes: ptSet.map((p) => ({ value: p, label: p, count: ptCounts.get(p) ?? 0 })),
    experienceLevels: lvlList.map((l) => ({
      value: l,
      label: l,
      count: lvlCounts.get(l) ?? 0,
    })),
    motorTypes: mtList
      .filter((m) => baseItems.some((i) => i.attributes?.motor_type === m))
      .map((m) => ({ value: m, label: m, count: mtCounts.get(m) ?? 0 })),
    connectorTypes: connSet.map((c) => ({ value: c, label: c, count: connCounts.get(c) ?? 0 })),
    librarySupport: libSet.map((l) => ({ value: l, label: l, count: libCounts.get(l) ?? 0 })),
    powerSources: psSet.map((p) => ({ value: p, label: p, count: psCounts.get(p) ?? 0 })),
    priceBounds,
    inStockCount: baseItems.filter((i) => matchesFilters(i, filters, "inStockOnly") && i.inStock)
      .length,
    onSaleCount: baseItems.filter(
      (i) => matchesFilters(i, filters, "onSaleOnly") && i.mrpPaise > i.pricePaise
    ).length,
    beginnerCount: baseItems.filter(
      (i) =>
        matchesFilters(i, filters, "beginnerFriendlyOnly") &&
        (i.attributes?.beginner_friendly || i.level === "beginner")
    ).length,
    noSolderingCount: baseItems.filter(
      (i) =>
        matchesFilters(i, filters, "noSolderingOnly") &&
        (i.solderingRequired === false || i.attributes?.soldering_required === false)
    ).length,
    tutorialCount: baseItems.filter(
      (i) =>
        matchesFilters(i, filters, "hasTutorialOnly") &&
        (i.hasTutorial || i.attributes?.has_tutorial)
    ).length,
    verifiedCount: baseItems.filter(
      (i) =>
        matchesFilters(i, filters, "verifiedOnly") &&
        (i.electricalVerified === "verified" || i.attributes?.verification_status === "verified")
    ).length,
  };
}

export function parseFiltersFromParams(sp: URLSearchParams): FilterState {
  const list = (k: string) => {
    const v = sp.get(k);
    return v ? v.split(",").filter(Boolean) : [];
  };
  const num = (k: string) => {
    const v = sp.get(k);
    if (!v) return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };

  return {
    ...DEFAULT_FILTERS,
    categorySlug: sp.get("category") ?? undefined,
    inStockOnly: sp.get("inStock") !== "0",
    minPricePaise: num("minPrice"),
    maxPricePaise: num("maxPrice"),
    brands: list("brand"),
    minRating: num("rating"),
    onSaleOnly: sp.get("sale") === "1",
    freeShippingOnly: sp.get("freeShip") === "1",
    fastDeliveryOnly: sp.get("fast") === "1",
    compatibleWith: sp.get("compat") ?? undefined,
    sizeClasses: list("size"),
    minWeightG: num("minWeight"),
    maxWeightG: num("maxWeight"),
    voltages: list("voltage"),
    interfaces: list("iface"),
    beginnerFriendlyOnly: sp.get("beginner") === "1",
    noSolderingOnly: sp.get("noSolder") === "1",
    breadboardFriendlyOnly: sp.get("breadboard") === "1",
    projectTypes: list("project"),
    experienceLevels: list("level"),
    motorTypes: list("motorType"),
    librarySupport: list("lib"),
    connectorTypes: list("conn"),
    hasDatasheetOnly: sp.get("datasheet") === "1",
    hasCodeExampleOnly: sp.get("code") === "1",
    hasTutorialOnly: sp.get("tutorial") === "1",
    powerSources: list("power"),
    lowPowerOnly: sp.get("lowPower") === "1",
    authenticity: (sp.get("auth") as FilterState["authenticity"]) ?? "all",
    verifiedOnly: sp.get("verified") === "1",
    minEfficiencyPercent: num("minEff"),
    minKv: num("minKv"),
    maxKv: num("maxKv"),
    minCapacityMah: num("minMah"),
    courseTags: list("course"),
    performanceTiers: list("tier"),
    ageRanges: list("age"),
    sort: (sp.get("sort") as FilterSort) ?? "relevance",
  };
}

export function serializeFiltersToParams(f: FilterState): URLSearchParams {
  const sp = new URLSearchParams();
  if (f.categorySlug) sp.set("category", f.categorySlug);
  if (!f.inStockOnly) sp.set("inStock", "0");
  if (f.minPricePaise !== undefined) sp.set("minPrice", String(f.minPricePaise));
  if (f.maxPricePaise !== undefined) sp.set("maxPrice", String(f.maxPricePaise));
  if (f.brands.length) sp.set("brand", f.brands.join(","));
  if (f.minRating !== undefined) sp.set("rating", String(f.minRating));
  if (f.onSaleOnly) sp.set("sale", "1");
  if (f.freeShippingOnly) sp.set("freeShip", "1");
  if (f.fastDeliveryOnly) sp.set("fast", "1");
  if (f.compatibleWith) sp.set("compat", f.compatibleWith);
  if (f.sizeClasses.length) sp.set("size", f.sizeClasses.join(","));
  if (f.minWeightG !== undefined) sp.set("minWeight", String(f.minWeightG));
  if (f.maxWeightG !== undefined) sp.set("maxWeight", String(f.maxWeightG));
  if (f.voltages.length) sp.set("voltage", f.voltages.join(","));
  if (f.interfaces.length) sp.set("iface", f.interfaces.join(","));
  if (f.beginnerFriendlyOnly) sp.set("beginner", "1");
  if (f.noSolderingOnly) sp.set("noSolder", "1");
  if (f.breadboardFriendlyOnly) sp.set("breadboard", "1");
  if (f.projectTypes.length) sp.set("project", f.projectTypes.join(","));
  if (f.experienceLevels.length) sp.set("level", f.experienceLevels.join(","));
  if (f.motorTypes.length) sp.set("motorType", f.motorTypes.join(","));
  if (f.librarySupport.length) sp.set("lib", f.librarySupport.join(","));
  if (f.connectorTypes.length) sp.set("conn", f.connectorTypes.join(","));
  if (f.hasDatasheetOnly) sp.set("datasheet", "1");
  if (f.hasCodeExampleOnly) sp.set("code", "1");
  if (f.hasTutorialOnly) sp.set("tutorial", "1");
  if (f.powerSources.length) sp.set("power", f.powerSources.join(","));
  if (f.lowPowerOnly) sp.set("lowPower", "1");
  if (f.authenticity && f.authenticity !== "all") sp.set("auth", f.authenticity);
  if (f.verifiedOnly) sp.set("verified", "1");
  if (f.minEfficiencyPercent !== undefined) sp.set("minEff", String(f.minEfficiencyPercent));
  if (f.minKv !== undefined) sp.set("minKv", String(f.minKv));
  if (f.maxKv !== undefined) sp.set("maxKv", String(f.maxKv));
  if (f.minCapacityMah !== undefined) sp.set("minMah", String(f.minCapacityMah));
  if (f.courseTags.length) sp.set("course", f.courseTags.join(","));
  if (f.performanceTiers.length) sp.set("tier", f.performanceTiers.join(","));
  if (f.ageRanges.length) sp.set("age", f.ageRanges.join(","));
  if (f.sort !== "relevance") sp.set("sort", f.sort);
  return sp;
}
