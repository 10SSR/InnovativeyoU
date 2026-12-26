# Shop Mode (`coming_soon` | `live`)

InnovativeyoU uses a **single switch** to control whether component selling is enabled.

## Default Mode
The default mode is **`coming_soon`**. In this mode:
- No prices, MRP, discounts, stock labels (`In Stock` / `Out of Stock`), cart icons, cart page, checkout, or `Add to Cart` buttons are shown anywhere.
- All cart, checkout, order, coupon, and payment webhook API routes return **`403 { error: "shop_not_live" }`** enforced on the server.
- Users can browse photos, names, and specs, save parts to **My parts list** (`/parts-list`) with their own optional prices, and join the launch waitlist (`shopWaitlist`) via **Notify me**.
- **Custom Projects** (3D printing, custom design, custom PCB) are quote requests and remain active.

## Where the Switch Lives
1. **Firestore override (highest priority):** `siteConfig/shop` document with `{ mode: "coming_soon" | "live" }`.
   - Toggle from **`/admin/shop`** (admin only).
   - Server cache refreshes every 30s (invalidated immediately on PATCH).
2. **Environment fallback:** `NEXT_PUBLIC_SHOP_MODE` or `SHOP_MODE` (`"coming_soon"` | `"live"`).
3. **Hard default:** `"coming_soon"`.

## Key Modules
- `src/lib/shop-mode.ts` — Isomorphic helpers (`getShopMode`, `isShopLive`, `isPriceVerified`, `getDisplayPrice`).
- `src/lib/shop-mode.server.ts` — Server resolver (`getEffectiveShopMode`, `requireShopLiveResponse`).
- `src/components/shop/shop-mode-provider.tsx` — React context (`useShopMode`, `useIsShopLive`).
- `src/stores/parts-list-store.ts` & `src/app/api/parts-list/route.ts` — Personal parts list.
- `src/app/api/shop-waitlist/route.ts` & `src/app/admin/shop-waitlist/page.tsx` — Waitlist with IP-hash rate limiting, dedupe, unsubscribe, and admin CSV export.

## Pre-Launch Checklist (Before Switching to `live`)
1. Replace all unverified seed prices with real supplier-backed GST-inclusive prices.
2. Mark `priceVerified: true` (and set `priceSource`) **only** on reviewed products — even in `live` mode, unverified products return `null` from `getDisplayPrice()` and are blocked at checkout (`403 price_unverified`).
3. Verify live stock quantities and shipping rules.
4. Configure production Razorpay keys and webhook secret.
5. Clear WPC / BIS compliance notes on wireless and lithium SKUs.
6. Re-enable order confirmation email flow and verify with a test order.
7. Toggle `/admin/shop` to **`live`** (or set `NEXT_PUBLIC_SHOP_MODE=live`).
