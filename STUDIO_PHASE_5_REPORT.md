# STUDIO_PHASE_5_REPORT.md — Limits, Usage, Credits & Admin

## Shipped
- **Credits Ledger (`src/lib/studio/credits.ts`)**:
  - Plain Firestore ledger only (`credits/{uid}` with `balance`, `grants[]`, `spends[]`).
  - **No payments integrated** — includes a clearly marked empty `StudioPaymentProvider` interface for future billing decisions.
- **Usage & Limits (`src/lib/studio/limits.ts`, `src/lib/studio/storage.ts`)**:
  - Logs real `usageMetadata` token counts, model name, stage (`planner`/`builder`/`reviewer`), latency, and outcome to `studioUsage`.
  - Configurable limits in `studioConfig/limits`: free generations/user/day, max builds/hour, max revisions/project/day, max concurrent builds/user, IP-hashed guest planner limit (signed-out users can plan & draw only; builds require login), and global daily token cap (`"Studio is resting, try later"`).
- **Honest Admin Metrics (`src/lib/studio/admin-metrics.ts`)**:
  - Pure aggregator returning real measured numbers only. Displays `"not enough data"` when completed build count < 5 and `"price not set"` until admin configures unit prices.
- **Admin API & Page**:
  - `GET/PATCH /api/admin/studio` (admin-only).
  - `/admin/studio` (`src/app/admin/studio/page.tsx` + `src/components/studio/admin-studio-client.tsx`).
- **Unit & E2E tests**:
  - `tests/unit/studio-phase5.test.ts` (2/2 passed).
  - `tests/e2e/studio-concept.spec.ts` added for Playwright verification.

## Measured Results
- All Studio unit tests (Phases 1–5 + existing `workspace-3d-studio.test.ts`): **24 passed / 0 failed**.
- `npm run typecheck`: **0 errors**.
- `npx eslint` on all new Studio files: **0 errors, 0 warnings**.

## Decisions You Need to Make Later
1. **Standalone wheels SKU**: `wheel` is unmapped (`null`) because `data/products.seed.json` only has the 4WD chassis kit (`IYU-037`). Decide whether to add standalone wheels to the catalogue.
2. **Pricing & payment provider**: Configure `tokenPricesPerMillion` in `/admin/studio` once you want cost estimates, and choose a payment provider/model if you later monetize `credits/{uid}`.
3. **Reviewer AI threshold**: Monitor the real `reviewerChangedOutcomeRate` on `/admin/studio` after initial traffic to decide whether to keep `reviewerEnabled` on by default.
