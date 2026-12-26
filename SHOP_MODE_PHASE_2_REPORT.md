# Shop Mode — Phase 2 Report

## Completed
- `src/components/shop/coming-soon-banner.tsx`: Calm banner reading `"Our shop is coming soon. You can browse parts and build your list now."` with link to `/parts-list` and compact inline Notify Me form.
- `src/components/shop/product-card.tsx`: Uses `getDisplayPrice()` and `useShopMode()`; in coming-soon mode shows photo, name, short spec, category, `"Coming soon"` badge, `"Add to my parts list"`, and `"Notify me"` (no price, no stock label, no cart button).
- `src/components/shop/product-detail-client.tsx`: Replaced buy box with Coming Soon banner, `"Add to my parts list"`, and inline `"Notify me when it's available"` form when not live; related/alternative items show `"Coming soon"` instead of price.
- `src/components/shop/catalogue-view.tsx`: Added `<ComingSoonBanner showNotifyForm />`; hid price sort options (`price_asc`, `price_desc`), price/out-of-stock filter chips, prices, stock labels, and cart buttons in coming-soon mode.
- `src/components/layout/header.tsx` & `src/components/layout/topbar.tsx`: Replaced Cart icon/badge with "My parts list" icon/badge (`/parts-list`) when shop is not live.
- `src/app/(shop)/cart/page.tsx`: Redirects to `/shop?notice=coming_soon` and shows coming-soon message when not live.
- `src/app/checkout/page.tsx`: Server-side redirects to `/shop?notice=coming_soon` when not live.
- Confirmed no `application/ld+json` product `offers`/`price` exists in `src/`.
