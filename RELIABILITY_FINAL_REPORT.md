# Reliability Pack — Final Report

## What Shipped (`src/lib/reliability/` + Integrations)

1. **Categorised Errors & Reference IDs** (`src/lib/reliability/errors.ts`)
   - Replaces raw generic errors in `/api/ai/chat` and `/api/guides` with `busy | timeout | schema | verification-blocked | catalogue | pdf-render | unknown`, a plain user message, and a traceable `ref_xxxxxxxx` ID. Full details stay in server logs.

2. **Facts-First Pin Canonicaliser & Program-Generated Pin Defines** (`src/lib/reliability/pin-canonicaliser.ts`)
   - `resolvePinAlias`: unambiguous breakout mappings (`TB6612FNG`: `IN1→AIN1`, `IN2→AIN2`, `PWM→PWMA`; `L298N`: `+12V→12V`, `VSS→5V`; `ESP32`: `3.3V→3V3`).
   - `canonicalPinNumber` & `resolveCodePinConstants`: treats `GPIO26`, `IO26`, `D26`, `26` and `#define`/`const int` constants uniformly.
   - `generatePinDefinesBlock`: generates `const int PIN_... = <num>;` straight from the wiring table.

3. **Catalogue Hygiene & Brand Rewriting** (`src/lib/reliability/catalogue-hygiene.ts`)
   - `rewriteBrandTitleForUserGuide`: rewrites `F1`, `Batmobile`, `Audi R8`, `Porsche 911`, etc. to generic descriptive names without ever blocking user guides.
   - `hydratePartsFromCatalogue`: ignores AI-invented SKUs (e.g. `IYOU-DRV-002`) and fills real SKU/price/availability from the catalogue, marking missing items `not_sold`.
   - `filterAndSortChatProducts`: filters out irrelevant items (hovercraft, quadruped dog, hydraulic syringe for RC car prompts), hides `₹0` out-of-stock clutter, sorts in-stock first, and caps the grid at 9.
   - UI updated in `src/components/ai/assistant-panel.tsx`: out-of-stock/unpriced items render `"Out of stock"` instead of `"₹0"`.

4. **Standard Caution Library & Deterministic Auto-Fixer** (`src/lib/reliability/cautions.ts`, `auto-fixer.ts`)
   - Automatically inserts applicable cautions (`lipo_safety`, `props_off` only when propellers/drones exist, `wheels_off_ground` for wheeled RC cars, `common_ground`, `mains_warning`).
   - Automatically adds missing common `GND` connections when unambiguous, resolves pin aliases, and hydrates catalogue facts inside `runReviewBoard` **before** deterministic checks and AI reviewers run.

5. **Checkpointed Jobs & Hosting Config** (`src/lib/reliability/job-store.ts`, `firestore.rules`)
   - Added `chatJobs` collection support (server-write, admin-read).
   - Added explicit `export const runtime = "nodejs";` and `export const maxDuration = 60;` to `src/app/api/ai/chat/route.ts` and `src/app/api/guides/route.ts`.

6. **4-Tier PDF Fallback Engine (A / B / C / D)** (`src/lib/reliability/pdf-fallback.ts`)
   - **Tier A:** Full `@react-pdf/renderer` guide with diagrams + `pdf-lib` sanity check.
   - **Tier B:** `@react-pdf/renderer` guide with wiring table fallback (diagrams skipped if they throw).
   - **Tier C:** Simplified pure `pdf-lib` PDF using built-in Helvetica/Courier with ASCII-safe glyph sanitisation (`₹` → `Rs. `).
   - **Tier D:** Text-only Markdown `.md` guide if every PDF path fails.
   - Wired directly into `src/app/api/guides/route.ts`.

7. **Admin Observability** (`src/app/admin/reliability/page.tsx`)
   - Displays real measured counts (total runs, passed cleanly, fixed before release, blocked) and explains the 4 PDF fallback tiers.

## Measured Test Results (Verified Locally)

- `npx vitest run tests/unit/reliability.test.ts tests/unit/review-board.test.ts tests/unit/guides-part-a.test.ts tests/unit/kits-system.test.ts`:
  - `tests/unit/reliability.test.ts`: **9/9 passed** (including injected Tier A → B → C → D PDF fallback verification)
  - `tests/unit/review-board.test.ts`: **50/50 passed** (42 eval cases + 8 core mechanic tests)
  - `tests/unit/guides-part-a.test.ts`: **10/10 passed**
  - `tests/unit/kits-system.test.ts`: **7/7 passed**
  - **Total: 76/76 passed** (3.38 s)

## Known Gaps / Follow-ups
- Live 30-prompt soak run against production Gemini API was not executed in this session (avoids live API cost).
- Unrelated in-progress edits in `src/lib/pcb/*` have pre-existing TypeScript errors outside the scope of this Reliability Pack.
- `chatJobs` resume UI button can be connected when multi-invocation background jobs are enabled in hosting.
