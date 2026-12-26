# Shop Mode — Phase 3 Report

## Completed
- Waitlist API (`src/app/api/shop-waitlist/route.ts`):
  - `POST`: validates email with Zod, hashes IP with SHA-256 for rate limiting (`10 / 10min`), deduplicates by email hash doc ID (`shopWaitlist/{id}`), merges `productIds[]` and `categories[]`, stores `note`, `source`, `uid?`, `createdAt`.
  - Exact copy: `"We will email you once when the shop opens."` — no marketing consent assumed.
  - `DELETE`: one-click unsubscribe/delete by token or signed-in user email.
- Waitlist UI (`src/components/shop/notify-me-button.tsx`):
  - `<NotifyMeForm />` (email, optional "what would you buy?" note, category multi-select, one-click for logged-in users showing their account email, unsubscribe button after submit).
  - `<NotifyMeButton />` modal trigger for product cards and other surfaces.
- Admin waitlist dashboard (`src/app/admin/shop-waitlist/page.tsx`, `src/components/admin/admin-shop-waitlist.tsx`, `src/app/api/admin/shop-waitlist/route.ts`):
  - Real counts by product and category, newest requests table, CSV export (`?format=csv`).
  - Displays `"Not enough data"` when total submissions < 5. No invented metrics.
- Firestore rules: `shopWaitlist` is create-only for users, readable/writable/deletable by admins only.
