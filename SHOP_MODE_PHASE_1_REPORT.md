# Shop Mode — Phase 1 Report

## Completed
- Added isomorphic single-switch helpers in `src/lib/shop-mode.ts`:
  - `ShopMode = "coming_soon" | "live"` (default `"coming_soon"`)
  - `getShopMode(override?)`, `isShopLive(override?)`
  - `isPriceVerified(product)`, `getDisplayPrice(product, modeOverride?)` (returns `null` unless shop is `live` AND `priceVerified === true`)
  - Shared constants `SHOP_COMING_SOON_BANNER`, `SHOP_NOT_LIVE_CODE`, `SHOP_NOT_LIVE_MESSAGE`
- Added server-side resolver & guard in `src/lib/shop-mode.server.ts`:
  - Reads Firestore `siteConfig/shop` (`mode`) with 30s cache, falls back to env, defaults to `"coming_soon"`
  - `requireShopLiveResponse()` returns `403 { error: "shop_not_live", message: ... }`
- Added `SHOP_MODE` and `NEXT_PUBLIC_SHOP_MODE` to `src/lib/env.ts` and `src/lib/env.client.ts`.
- Added `priceVerified?: boolean` and `priceSource?: string | null` to `Product` (`src/types/domain.ts`) and `seedProductSchema` (`src/lib/catalogue/seed-loader.ts`, defaulting to `false` / `"unverified_seed"`).
- Added server guards (`403 shop_not_live`) to:
  - `src/app/api/cart/route.ts` (GET, PUT)
  - `src/app/api/checkout/create-order/route.ts` (POST; also enforces `priceVerified` per item when `live`)
  - `src/app/api/checkout/verify/route.ts` (POST)
  - `src/app/api/coupons/validate/route.ts` (POST)
  - `src/app/api/webhooks/razorpay/route.ts` (POST)
- Disabled `sendOrderConfirmationEmail` in `src/lib/email/resend.ts` when shop is not live.
- Added `ShopModeProvider` (`src/components/shop/shop-mode-provider.tsx`) mounted in `src/app/layout.tsx`, and hid `<CartDrawer />` when not live.
- Added Admin Shop Mode toggle API (`src/app/api/admin/shop/route.ts`) and page (`src/app/admin/shop/page.tsx`, `src/components/admin/admin-shop-toggle.tsx`).
- Updated `src/components/admin/admin-products-panel.tsx` to badge raw prices as "Unverified seed price" when `!priceVerified`.
- Updated `firestore.rules` with `siteConfig`, `shopWaitlist` (create-only for users, admin read/manage), and `users/{userId}/partsList` (owner-only).

## Verification
- `npx vitest run tests/unit/shop-mode.test.ts`: **11/11 passed**.
