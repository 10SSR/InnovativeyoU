# Review Board — Phase 0 Report (Inspect)

## What Exists & Will Be Reused

1. **Ask IU Chat Route** (`src/app/api/ai/chat/route.ts`)
   - Uses `@google/genai` with function calling (`AI_TOOL_DECLARATIONS`, `executeAiTool` in `src/lib/ai/tools.ts`).
   - Streams NDJSON events (`text`, `products`, `conversation`, `done`, `error`).
   - Enforces the 5-free-question guest quota (`checkAiAccessAndIncrement`, `refundAiUsage`) and signed-in daily safety cap via `src/lib/ai/rate-limit.ts` + `src/lib/ai/limits.config.ts`. **We will NOT modify this quota logic**; review board calls will NOT consume user questions.
   - Persists conversations via `src/lib/ai/conversations.ts`.
   - Records estimated token usage in `ai_usage` (`recordEstimatedTokenUsage`).

2. **Deterministic Compatibility Rules Engine** (`src/lib/compat/engine.ts`)
   - `evaluateCompatibility(components)` checks logic-level mismatch (3.3V vs 5V), motor driver requirement, stall current vs driver limit, external power budget, GPIO pin count, I2C conflicts, and LiPo safety reminders.
   - Reused directly by the Review Board deterministic checks layer.

3. **Verified Pinout Database** (`src/lib/guides/pinouts.ts`)
   - `lookupPinout(partNameOrSlug)` returns verified pins & logic level for `esp32-devkit-v1`, `uno-r3`, `hc-sr04`, `l298n`, `tb6612fng`, `sg90`, `ssd1306`, `dht11`, `4ch-logic-level-shifter`.
   - Unknown parts return `verified: false` (flagged "Not verified, check the datasheet").

4. **Catalogue Seed & Pricing** (`src/lib/catalogue/seed-loader.ts`)
   - Real SKU/name/price/availability lookup when verifying catalogue claims and preventing invented SKUs/prices.

5. **PDF Guide Pipeline** (`src/lib/guides/generator.ts`, `src/lib/guides/validate.ts`, `src/app/api/guides/route.ts`)
   - Already runs piece-by-piece generation, `validateGuide`, and PDF rendering. Will integrate Review Board checks for per-chunk and whole-document verification.

6. **Admin Pages & Firestore Rules** (`src/app/admin/*`, `firestore.rules`, `firestore.indexes.json`)
   - Admin access checks `request.auth.token.admin == true` in rules and `getCurrentUserAndProfile()` on server.
   - Existing server-only collections: `ai_usage`, `studioUsage`, `guide_usage`, `audit_log`. We will add `review_board_traces` (server-write, admin-read) and `review_board_cache` (server-only).

7. **Gaps to Close**
   - Chat currently streams unverified prose/code immediately before any safety or wiring check runs.
   - Missing shared `src/lib/review-board/` library with triage, structured draft, normaliser, comprehensive deterministic checks, independent AI reviewers, Judge, bounded repair loop, circuit breaker, cache, and trace ledger.
   - Missing `/admin/review-board` observability page.
   - Missing `evals/review-board/` deterministic + live evaluation suite.

## Next Step
Proceed to **Phase 1: Review Board Core Library** (`src/lib/review-board/`).
