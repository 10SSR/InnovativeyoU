# Review Board — Final Report

## What Ships

A shared, reusable **Review Board** library in `src/lib/review-board/` integrated into Ask IU chat, the PDF guide pipeline, and an admin observability dashboard:

### Core Library (`src/lib/review-board/`)
- `types.ts` — Shared types for risk tiers (`0 | 1 | 2 | 3`), `StructuredDraft`, deterministic check results, AI reviewer reports, Judge decision, `PublicReviewMeta`, and `PipelineTrace`.
- `config.ts` — Env-driven model configuration (`DRAFTER_MODEL`, `SAFETY_REVIEWER_MODEL`, `CODE_REVIEWER_MODEL`, `JUDGE_MODEL`, `TRIAGE_MODEL`), timeouts, wall-time cap, repair round cap (`2`), circuit breaker settings, and cache TTL. No hardcoded keys or models.
- `circuit-breaker.ts` — Per-reviewer circuit breaker plus timeout + single backoff retry for 429/5xx/timeout errors.
- `cache.ts` — SHA-256 hash of `StructuredDraft` with bounded TTL cache for reviewer results.
- `triage.ts` — Conservative risk tier classifier (0–3). Prompt-injection phrases are detected and escalate conservatively rather than lowering the tier.
- `draft-schema.ts`, `normaliser.ts`, `render.ts` — Shared Zod schema, tolerant JSON parser, deterministic normaliser (coercing numeric strings, unknown enums -> `"other"`, shorthand wiring fields), and deterministic Markdown renderer so the displayed wiring table matches exactly what was checked.
- `deterministic-checks.ts` — Programmatic checks reusing `evaluateCompatibility` (`src/lib/compat/engine.ts`) and `lookupPinout` (`src/lib/guides/pinouts.ts`):
  - Common ground (`common_ground`)
  - Logic level 3.3V vs 5V & high-voltage signals (`logic_level_mismatch`, `high_voltage_signal`)
  - Pin existence (with SKU -> name fallback and `+12V` power pin handling), ESP32 reserved flash pins (`GPIO6–11`), input-only pin misuse (`GPIO34/35/36/39`), boot-strap warnings, duplicate pin assignments
  - Unverified pinouts flagged `"Not verified, check the datasheet"`
  - Direct motor-on-GPIO (excluding motor drivers/ESCs) & bare relay without driver/flyback diode
  - LiPo/Li-ion charging protection check
  - Mains AC voltage hard block (non-fixable)
  - ESC/drone/propeller explicit `"props off"` caution check
  - Code consistency (board target match, numeric pin cross-check against wiring table, safe startup defaults)
  - Catalogue SKU & price accuracy against real tool-returned catalogue facts
  - Format completeness for Tier 2/3 & PDF guides
- `reviewers.ts` — Independent Safety Reviewer and Code Reviewer run in parallel with low temperature, draft-hash caching, circuit breakers, and timeout/retry.
- `judge.ts` — Deterministic merge enforcing that an AI reviewer's `"ok"` can **never** override a deterministic `"fail"`.
- `pipeline.ts` — Full pipeline orchestrator with max 2 repair rounds, wall-time cap, graceful Tier 2 degradation (`"AI review unavailable, automatic checks only"`), and Tier 3 fail-closed holding (with cautions).
- `drafter.ts` — Gemini structured draft caller + targeted repair pass.
- `guide-adapter.ts` — Whole-document PDF guide check (step numbering continuity, no leftover placeholders, full Review Board deterministic checks).
- `trace-store.ts` — Server-only Firestore trace writer (`review_board_traces`) and metrics aggregator.

### UI & Routes
- `src/components/ai/review-board-badge.tsx` — Live `ReviewStageChips` and `ReviewBoardSummary` (status badge, tap-to-expand **What was checked** panel, Tier 3 **Important Cautions** block, elapsed time, retry button on blocked answers; `data-testid` on every new element).
- `src/app/api/ai/chat/route.ts` — Tier 0 & 1 keep fast streaming; Tier 2 & 3 hold back the final answer until the Review Board Judge releases it. Guest 5-free-question quota logic is untouched.
- `src/components/ai/assistant-panel.tsx` — Handles `stage` and `review` events, hides **Create PDF guide** and **Save to Project** on blocked answers.
- `src/lib/guides/generator.ts` — Runs `runGuideWholeDocumentCheck` before releasing PDF bytes.
- `src/app/admin/review-board/page.tsx` — Admin observability page showing measured runs, repair rate, blocked runs, avg latency & tokens by tier, top failed checks, and recent blocked traces (shows `"Not enough data yet"` when sample < 10).
- `firestore.rules` & `firestore.indexes.json` — `review_board_traces` (server-write, admin-read) and `review_board_cache` (server-only) + composite indexes.

### Evaluation Suite & Docs
- `evals/review-board/cases.ts` — **42 deterministic eval cases** across Tier 0/1/2/3, common ground, logic levels, motor/relay protection, LiPo, mains, ESC/props, pin rules, code consistency, catalogue SKU/price, completeness, and prompt injection.
- `evals/review-board/run-live.mjs` — `pnpm eval:live` live runner stub requiring `GEMINI_API_KEY`.
- `tests/unit/review-board.test.ts` — Runs all 42 eval cases plus 8 core mechanic tests.
- `docs/review-board.md` — Architecture, env vars, how to add a check, how to add a reviewer.

## Measured Results (Verified Locally)

- **Deterministic eval suite & unit tests (`vitest run`):**
  - `tests/unit/review-board.test.ts`: **50/50 passed** (39 ms) — 42/42 eval cases + 8 core mechanic tests
  - `tests/unit/guides-part-a.test.ts`: **10/10 passed** (1,328 ms)
  - `tests/unit/kits-system.test.ts`: **7/7 passed** (25 ms)
  - **Total: 67/67 passed**
- **TypeScript (`npx tsc --noEmit`):** passed (exit code 0)
- **Live model eval (`pnpm eval:live`):** Not executed in this session (no live API cost incurred). Live latency, token counts, and pass rates will populate `/admin/review-board` from real traffic and `pnpm eval:live` once run with `GEMINI_API_KEY`.

## Bugs Caught & Fixed During Build
1. `lookupPinout` used SKU first without falling back to part name (`pin-nonexistent-fail` eval case caught this).
2. `Brushless ESC` matched `MOTOR_REGEX` and was misclassified as a bare motor on GPIO (`esc-props-with-caution-pass` caught this).
3. `lipo_charger_required` fired on warning text like `"charged wrongly"` in `sample-guide.json` instead of charging instructions.
4. Power-pin skip regex missed leading `+` on `"+12V"` terminals (`sample-guide.json` L298N wiring caught this).
5. Removed accidental `"use server";` directive from server-only helper `src/lib/review-board/drafter.ts`.

## Known Gaps / Next Decisions
- Live end-to-end Playwright test against a real Gemini key and live `evals/review-board/run-live.mjs` benchmark can be run when you want measured live latency/token baselines per model.
- 3D Concept Studio integration can call the same `runReviewBoard` library directly when ready.
- Set optional env vars (`DRAFTER_MODEL`, `SAFETY_REVIEWER_MODEL`, `CODE_REVIEWER_MODEL`, `JUDGE_MODEL`, `TRIAGE_MODEL`) in deployment if you want different models/providers per reviewer.
