import { formatINR } from "@/lib/utils/format";

export type ShopMode = "coming_soon" | "live";

export const SHOP_COMING_SOON_BANNER =
  "Our shop is coming soon. You can browse parts and build your list now.";

export const SHOP_NOT_LIVE_CODE = "shop_not_live" as const;

export const SHOP_NOT_LIVE_MESSAGE =
  "Our shop is coming soon. Component purchasing is currently disabled — you can browse parts and build your personal parts list.";

export function normalizeShopMode(value: unknown): ShopMode {
  if (typeof value === "string" && value.trim().toLowerCase() === "live") {
    return "live";
  }
  return "coming_soon";
}

/**
 * Resolves the current shop mode from an explicit override (e.g. Firestore `siteConfig/shop`)
 * or environment variables. Always defaults to `"coming_soon"`.
 */
export function getShopMode(override?: string | null): ShopMode {
  if (override !== undefined && override !== null && override !== "") {
    return normalizeShopMode(override);
  }
  const envVal =
    typeof process !== "undefined"
      ? (process.env.NEXT_PUBLIC_SHOP_MODE ?? process.env.SHOP_MODE)
      : undefined;
  return normalizeShopMode(envVal);
}

/**
 * Single switch helper usable on both server and client.
 */
export function isShopLive(override?: string | null): boolean {
  return getShopMode(override) === "live";
}

export interface PriceableProduct {
  price_paise?: number | null;
  mrp_paise?: number | null;
  priceVerified?: boolean | null;
  price_verified?: boolean | null;
}

export interface DisplayPrice {
  pricePaise: number;
  mrpPaise: number;
  formatted: string;
  mrpFormatted: string | null;
}

export function isPriceVerified(product: PriceableProduct | null | undefined): boolean {
  if (!product) return false;
  return product.priceVerified === true || product.price_verified === true;
}

/**
 * Returns a formatted display price ONLY when the shop is live AND the product's
 * price is explicitly marked `priceVerified: true`. Otherwise returns `null`.
 */
export function getDisplayPrice(
  product: PriceableProduct | null | undefined,
  modeOverride?: string | null
): DisplayPrice | null {
  if (!isShopLive(modeOverride)) return null;
  if (!isPriceVerified(product)) return null;
  const pricePaise = Number(product?.price_paise ?? 0);
  if (!Number.isFinite(pricePaise) || pricePaise <= 0) return null;
  const mrpPaise = Number(product?.mrp_paise ?? 0);
  const showMrp = Number.isFinite(mrpPaise) && mrpPaise > pricePaise;
  return {
    pricePaise,
    mrpPaise: showMrp ? mrpPaise : pricePaise,
    formatted: formatINR(pricePaise),
    mrpFormatted: showMrp ? formatINR(mrpPaise) : null,
  };
}
