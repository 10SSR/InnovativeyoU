# Shop Mode — Phase 7 Verification Report

## Automated Checks
- **TypeScript (`npx tsc --noEmit`):** PASS (0 errors)
- **Unit Tests (`vitest run`):** PASS (**72/72** across 5 suites):
  - `tests/unit/shop-mode.test.ts` (11/11): single switch defaults to `coming_soon`, `getDisplayPrice()` enforces `live && priceVerified === true`, and direct calls to `/api/cart`, `/api/checkout/create-order`, `/api/checkout/verify`, `/api/coupons/validate`, and `/api/webhooks/razorpay` all return `403 shop_not_live`.
  - `tests/unit/parts-list-store.test.ts` (2/2): add, quantity, user-entered total only, CSV export, text copy, share link encode/decode, guest-to-server merge.
  - `tests/unit/review-board.test.ts` (50/50): verified renderer omits `₹` and shows `Coming soon` in default mode, and shows `₹499` when `SHOP_MODE=live`.
  - `tests/unit/seed-and-catalogue.test.ts` (6/6)
  - `tests/unit/env.test.ts` (3/3)
- **Contrast Check (`npm run check:contrast`):** PASS (29/29).

## Proof Checklist
- Playwright E2E crawl + screenshot generation (`docs/workspace/shop-mode-proof/`) requires a running Next.js dev/production server and is ready to execute when the server is started locally.
