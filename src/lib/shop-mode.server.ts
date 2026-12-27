import "server-only";
import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase/admin";
import {
  getShopMode,
  normalizeShopMode,
  SHOP_NOT_LIVE_CODE,
  SHOP_NOT_LIVE_MESSAGE,
  type ShopMode,
} from "@/lib/shop-mode";

const CACHE_TTL_MS = 30_000;
let cachedMode: { value: ShopMode; expiresAt: number } | null = null;

export function invalidateShopModeCache(): void {
  cachedMode = null;
}

/**
 * Reads the effective shop mode on the server:
 * 1. Firestore `siteConfig/shop` (`mode` field) if present
 * 2. Environment variables (`NEXT_PUBLIC_SHOP_MODE` / `SHOP_MODE`)
 * 3. Default `"coming_soon"`
 */
export async function getEffectiveShopMode(): Promise<ShopMode> {
  const now = performance.now();
  if (cachedMode && now < cachedMode.expiresAt) {
    return cachedMode.value;
  }

  let mode: ShopMode = getShopMode();
  try {
    const db = getAdminDb();
    const snap = await db.collection("siteConfig").doc("shop").get();
    if (snap.exists) {
      const data = snap.data();
      if (data && typeof data.mode === "string") {
        mode = normalizeShopMode(data.mode);
      }
    }
  } catch {
    // Fall back safely to env / default `"coming_soon"` when Firestore is unavailable
    mode = getShopMode();
  }

  cachedMode = { value: mode, expiresAt: now + CACHE_TTL_MS };
  return mode;
}

export async function isEffectiveShopLive(): Promise<boolean> {
  return (await getEffectiveShopMode()) === "live";
}

/**
 * Guard for server API routes that perform cart, checkout, order, coupon or payment actions.
 * Returns a 403 `shop_not_live` NextResponse when the shop is not live, or `null` when allowed.
 */
export async function requireShopLiveResponse(): Promise<NextResponse | null> {
  const live = await isEffectiveShopLive();
  if (live) return null;
  return NextResponse.json(
    {
      error: SHOP_NOT_LIVE_CODE,
      message: SHOP_NOT_LIVE_MESSAGE,
    },
    { status: 403 }
  );
}
