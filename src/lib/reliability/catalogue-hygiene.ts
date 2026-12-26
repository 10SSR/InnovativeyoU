import type { DraftPart } from "@/lib/review-board/types";
import type { CatalogueItemFact } from "@/lib/review-board/deterministic-checks";
import type { Product } from "@/types/domain";

const BRAND_REWRITES: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /\b(formula\s*1|formula\s*one|f1)\b/gi, replacement: "Open-Wheel" },
  { pattern: /\b(batmobile|dark\s+knight|batman)\b/gi, replacement: "Stealth" },
  { pattern: /\b(audi\s*r8|ferrari|mclaren|porsche\s*911|lamborghini|bugatti)\b/gi, replacement: "Sports-Style" },
  { pattern: /\b(red\s+bull\s+racing|mercedes-amg\s+petronas)\b/gi, replacement: "Racing" },
  { pattern: /\b(lego)\b/gi, replacement: "Modular Brick" },
  { pattern: /\b(dji)\b/gi, replacement: "Compact" },
  { pattern: /\b(hot\s+wheels|mattel)\b/gi, replacement: "Die-Cast Style" },
];

/**
 * Rewrites trademarked brand/franchise names into generic descriptive titles
 * for user-facing PDF guides WITHOUT ever blocking the user's request.
 */
export function rewriteBrandTitleForUserGuide(title: string): {
  title: string;
  rewritten: boolean;
} {
  let out = title.trim();
  let rewritten = false;
  for (const rule of BRAND_REWRITES) {
    if (rule.pattern.test(out)) {
      out = out.replace(rule.pattern, rule.replacement);
      rewritten = true;
    }
  }
  out = out.replace(/\b(styled|style)\s+(styled|style)\b/gi, "Style").replace(/\s{2,}/g, " ").trim();
  return { title: out, rewritten };
}

/**
 * Hydrates SKU, price, and availability from the REAL catalogue.
 * Never trusts AI-invented SKUs: any SKU not in the real catalogue is cleared.
 */
export function hydratePartsFromCatalogue(
  parts: DraftPart[],
  catalogue: CatalogueItemFact[]
): { parts: DraftPart[]; fixes: string[] } {
  if (catalogue.length === 0) return { parts, fixes: [] };
  const bySku = new Map(catalogue.map((c) => [c.sku.trim().toUpperCase(), c]));
  const fixes: string[] = [];

  const hydrated = parts.map((p) => {
    const skuKey = p.sku ? p.sku.trim().toUpperCase() : "";
    let match = skuKey ? bySku.get(skuKey) : undefined;

    if (!match) {
      const pName = p.name.trim().toLowerCase();
      match = catalogue.find(
        (c) =>
          c.name.trim().toLowerCase() === pName ||
          c.name.trim().toLowerCase().includes(pName) ||
          pName.includes(c.name.trim().toLowerCase())
      );
    }

    if (match) {
      if (p.sku && p.sku.trim().toUpperCase() !== match.sku.trim().toUpperCase()) {
        fixes.push(`FIXED: replaced unverified SKU "${p.sku}" with real catalogue SKU "${match.sku}" for ${p.name}`);
      }
      return {
        ...p,
        sku: match.sku,
        priceInr: match.priceInr,
        inCatalogue: true,
        availability: match.availability,
      };
    }

    if (p.sku) {
      fixes.push(`FIXED: cleared unverified SKU "${p.sku}" for "${p.name}" (marked Not sold by us)`);
    }
    return {
      ...p,
      sku: null,
      priceInr: null,
      inCatalogue: false,
      availability: "not_sold" as const,
    };
  });

  return { parts: hydrated, fixes };
}

const CAR_EXCLUDE_REGEX = /\b(hovercraft|quadruped|robot\s+dog|hydraulic\s+syringe|drone\s+frame|freestyle\s+d|boat)\b/i;
const DRONE_EXCLUDE_REGEX = /\b(hovercraft|quadruped|robot\s+dog|hydraulic\s+syringe|drift\s+rc|rock\s+crawler|boat)\b/i;

/**
 * Filters irrelevant products, hides ₹0 / out-of-stock unpriced clutter,
 * sorts in-stock items first, and caps the grid to keep recommendations focused.
 */
export function filterAndSortChatProducts(
  products: Product[],
  userPrompt: string,
  maxItems = 9
): Product[] {
  const promptLower = userPrompt.toLowerCase();
  const isCar = /\b(car|rc|rover|chassis|batmobile|r8|f1|porsche|robot\s+car|line\s+follow)\b/.test(promptLower);
  const isDrone = /\b(drone|quadcopter|fpv|multirotor)\b/.test(promptLower);

  const relevant = products.filter((p) => {
    const name = p.name ?? "";
    if (isCar && CAR_EXCLUDE_REGEX.test(name)) return false;
    if (isDrone && DRONE_EXCLUDE_REGEX.test(name)) return false;
    // Drop unpriced ₹0 out-of-stock noise
    if (p.stock_qty <= 0 && (p.price_paise ?? 0) <= 0) return false;
    return true;
  });

  const sorted = relevant.sort((a, b) => {
    const aIn = a.stock_qty > 0 ? 1 : 0;
    const bIn = b.stock_qty > 0 ? 1 : 0;
    if (aIn !== bIn) return bIn - aIn;
    return (a.price_paise ?? 0) - (b.price_paise ?? 0);
  });

  return sorted.slice(0, maxItems);
}
