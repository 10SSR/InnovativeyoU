# Shop Mode — Phase 6 Report

## Completed
- `src/app/sitemap.ts`: Added `/parts-list`; confirmed `/cart` and `/checkout` are excluded.
- `src/app/robots.ts`: Verified `/cart` and `/checkout` remain disallowed.
- Verified homepage (`src/app/page.tsx`, `src/components/home/*.tsx`) contains no `"Shop now"`, `"Trusted by"`, `₹`, or `"Add to Cart"` strings.
- `src/components/shop/kits-catalogue-client.tsx` & `src/components/shop/kit-detail-client.tsx`: Gated kit prices, stock status, and buy controls behind `useIsShopLive()`.
- Order confirmation emails (`src/lib/email/resend.ts`) are already disabled when `!isEffectiveShopLive()`.
- Created `docs/shop-mode.md` documenting the flag, architecture, and pre-launch checklist.
