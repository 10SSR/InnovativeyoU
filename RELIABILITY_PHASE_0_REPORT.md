# Reliability — Phase 0 Report (Reproduce & Inspect)

## True Root Causes Found in Code

| # | Symptom | Exact Location / Root Cause |
|---|---|---|
| 1 | `"Naming policy check failed: Blocked term 'formula 1'"` (printed twice) | Store IP check (`checkIpAndNaming`) was run on user-private PDF guides in `src/lib/guides/validate.ts`. Already downgraded to non-blocking warning in prior fix; Phase 2 adds deterministic generic title rewriting for guides while preserving user's original prompt. |
| 2 | `"The AI assistant encountered an error"` + grid of ₹0 out-of-stock irrelevant products | `src/app/api/ai/chat/route.ts` lines 481/489 emit a generic catch-all with no error category or reference ID. `src/components/ai/assistant-panel.tsx` line 1146 renders `{formatINR(prod.price_paise)}` unconditionally (showing `₹0` for out-of-stock/unpriced items) and renders all tool-collected products without filtering/sorting/capping. |
| 3 | `"ESC / propeller caution"` false positive on wheeled RC car + LiPo block | `ESC_OR_PROP_REGEX` matched `"esc"` regardless of whether propellers/rotors exist (already tightened). Phase 3 formalizes data-driven `appliesWhen` + **standard caution library** inserted deterministically as `FIXED`. |
| 4 | `"Pin 'IN1', 'IN2', 'PWM' does not exist in our verified pinout for TB6612FNG"` | Drafter/PDF prompt wasn't given the verified pinout aliases, and checker had no canonical alias table for `IN1→AIN1`, `IN2→AIN2`, `PWM→PWMA`. |
| 5 | `"Code references pin(s) 26, 27 that do not appear in the wiring table"` | AI generated pin numbers independently in `code[]` and `wiring[]`. Phase 2 adds a deterministic **pin canonicaliser** (`GPIO26`/`IO26`/`D26`/`26` + `#define`/`const int` resolution) and **program-generated pin-definition block** (`const int AIN1 = 26;`). |
| 6 | Invented SKUs like `IYOU-DRV-002` | AI was asked to type SKUs instead of picking part IDs while the program fills SKU/price/stock from the real catalogue. Phase 2 enforces program-side SKU/price/stock hydration and ignores any invented SKU. |
| 7 | `"Could not build the PDF guide. Please try again."` | Generic catch in `src/app/api/guides/route.ts` line 268 wrapped both PDF rendering and Firebase Storage upload with no fallback tiers. Phase 5 adds **4 fallback tiers (A/B/C/D)** so the user always gets a downloadable file (or a specific categorized reason + reference ID). |
| 8 | Two overlapping validators (`validate.ts` & `review-board/deterministic-checks.ts`) | `src/lib/guides/validate.ts` still contained its own duplicate `"Wiring safety blocker: Missing common ground (GND)"` error text alongside `src/lib/review-board/deterministic-checks.ts`. Phase 1 unifies them and eliminates duplicate messages. |
| 9 | Long sequential latency (16–29 s) & Retry restarting from scratch | Chat/PDF runs lacked a persistent checkpointed job abstraction with resume-from-stage and error categories. Phase 4 adds `src/lib/reliability/job-store.ts`. |

## Hosting & PDF Configuration
- **PDF library:** `@react-pdf/renderer` (pure JS, runs in Node with bundled `Inter.ttf` & `PlusJakartaSans.ttf`, no Chromium/Python) + `pdf-lib` for post-render parsing/validation.
- **No `maxDuration` export** was set on `src/app/api/ai/chat/route.ts` or `src/app/api/guides/route.ts` — Phase 4 adds explicit `export const maxDuration = 60;` and `export const runtime = "nodejs";`.

## Next Step
Proceed to **Phase 1: Error Categories, Reference IDs & Deduplication** (`src/lib/reliability/`).
