# Shop Mode — Final Report

InnovativeyoU is now running in **`SHOP_MODE = "coming_soon"`** by default. No prices, stock labels, cart, checkout, or `Add to Cart` controls are exposed to users anywhere in the primary shop, header, search/filter sidebar, AI chat, Studio, Workspace, Community, kits, or PDF/review-board pipelines. All buying/cart/checkout/coupon/payment API routes enforce **`403 shop_not_live`** on the server.

Custom Projects (3D printing, custom design, custom PCB) remain untouched as quote requests.

## Files Created
- `src/lib/shop-mode.ts` — Isomorphic single-switch helpers (`getShopMode`, `isShopLive`, `isPriceVerified`, `getDisplayPrice`)
- `src/lib/shop-mode.server.ts` — Server resolver (`siteConfig/shop` with 30s cache + env fallback) and `requireShopLiveResponse()`
- `src/components/shop/shop-mode-provider.tsx` — React context (`ShopModeProvider`, `useShopMode`, `useIsShopLive`)
- `src/components/shop/coming-soon-banner.tsx` — Calm banner + link to `/parts-list`
- `src/components/shop/notify-me-button.tsx` — `<NotifyMeForm />` & `<NotifyMeButton />`
- `src/components/shop/add-to-parts-list-button.tsx` — `<AddToPartsListButton />`
- `src/stores/parts-list-store.ts` — Personal parts list Zustand store + CSV / text / share link utilities
- `src/app/api/parts-list/route.ts` — Authenticated `GET`/`PUT` syncing `users/{uid}/partsList`
- `src/app/(shop)/parts-list/page.tsx` & `src/components/shop/parts-list-client.tsx` — `/parts-list` page with read-only share support, copy, CSV, print/PDF, and user-entered prices
- `src/app/api/shop-waitlist/route.ts` — Waitlist `POST` (IP-hash rate limited, deduped) & `DELETE` (unsubscribe)
- `src/app/api/admin/shop/route.ts`, `src/app/admin/shop/page.tsx`, `src/components/admin/admin-shop-toggle.tsx` — Admin shop mode toggle
- `src/app/api/admin/shop-waitlist/route.ts`, `src/app/admin/shop-waitlist/page.tsx`, `src/components/admin/admin-shop-waitlist.tsx` — Admin waitlist dashboard + CSV export
- `tests/unit/shop-mode.test.ts` & `tests/unit/parts-list-store.test.ts` — Unit tests
- `docs/shop-mode.md` — Documentation & pre-launch checklist
- `SHOP_MODE_PHASE_0_REPORT.md` through `SHOP_MODE_PHASE_7_REPORT.md`

## Files Modified
- `src/lib/env.ts`, `src/lib/env.client.ts` — Added `SHOP_MODE` / `NEXT_PUBLIC_SHOP_MODE` (default `coming_soon`)
- `src/types/domain.ts`, `src/lib/catalogue/seed-loader.ts` — Added `priceVerified` (default `false`) and `priceSource`
- `src/app/api/cart/route.ts`, `src/app/api/checkout/create-order/route.ts`, `src/app/api/checkout/verify/route.ts`, `src/app/api/coupons/validate/route.ts`, `src/app/api/webhooks/razorpay/route.ts` — Server-side `403 shop_not_live` guards (+ `403 price_unverified` in live mode)
- `src/lib/email/resend.ts` — Disabled order confirmation email when not live
- `firestore.rules` — Added `siteConfig`, `shopWaitlist` (create-only for users, admin read), and `users/{uid}/partsList` (owner-only)
- `src/app/layout.tsx` — Mounted `<ShopModeProvider>` and gated `<CartDrawer />`
- `src/components/layout/header.tsx`, `src/components/layout/topbar.tsx` — Replaced cart icon with `/parts-list` icon when not live
- `src/app/(shop)/cart/page.tsx`, `src/app/checkout/page.tsx` — Redirect to `/shop?notice=coming_soon` when not live
- `src/components/shop/product-card.tsx`, `src/components/shop/product-detail-client.tsx`, `src/components/shop/catalogue-view.tsx`, `src/components/shop/amazon-filter-sidebar.tsx` — Coming-soon UI, banner, removed price sort/filters/stock facets
- `src/components/shop/kits-catalogue-client.tsx`, `src/components/shop/kit-detail-client.tsx` — Gated kit pricing & stock
- `src/components/community/parts-used-panel.tsx`, `src/components/studio/parts-table.tsx`, `src/components/workspace/project-workspace-client.tsx` — Replaced cart buttons with "Add to my parts list"
- `src/lib/ai/system-prompt.ts`, `src/components/ai/assistant-panel.tsx` — Mandatory no-price/no-stock rule and parts-list/notify-me cards
- `src/lib/guides/pdf-renderer.tsx`, `src/lib/review-board/render.ts` — Replaced price/stock/catalogue columns with coming-soon wording
- `src/components/admin/admin-products-panel.tsx` — Labelled unverified seed prices
- `src/app/sitemap.ts` — Added `/parts-list`
- `tests/unit/review-board.test.ts` — Updated renderer test for both `coming_soon` and `live` modes

## Remaining Items / Follow-up Notes
- Existing `src/components/shop/kits-section.tsx` and `src/components/shop/build-own-kit-client.tsx` still have legacy `formatINR` references for live-mode rendering; they are not linked as primary purchase flows in coming-soon mode, and can be audited further before switching to live.
- Live browser screenshot proof pack (`docs/workspace/shop-mode-proof/`) and full production `next build` can be run once the local dev server is started.
