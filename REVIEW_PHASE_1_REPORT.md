# Review Board — Phase 1 & 2 Report (Core Library & Structured Draft)

## Completed
- Created `src/lib/review-board/types.ts` (risk tiers, structured draft, deterministic check reports, AI reviewer reports, Judge verdict, public metadata, pipeline trace).
- Created `src/lib/review-board/config.ts` (all model names read from `DRAFTER_MODEL`, `SAFETY_REVIEWER_MODEL`, `CODE_REVIEWER_MODEL`, `JUDGE_MODEL`, `TRIAGE_MODEL` with env fallbacks; timeouts, retry/backoff, circuit breaker thresholds, repair cap = 2).
- Created `src/lib/review-board/circuit-breaker.ts` (per-reviewer circuit breaker + `withTimeoutAndRetry` with backoff on 429/5xx/timeout).
- Created `src/lib/review-board/cache.ts` (SHA-256 hash of structured draft + bounded TTL cache for reviewer reports).
- Created `src/lib/review-board/triage.ts` (conservative risk tier triage 0–3, prompt-injection detection that escalates rather than downgrading).
- Created `src/lib/review-board/draft-schema.ts`, `normaliser.ts`, `render.ts` (Zod schema, tolerant JSON parser, deterministic normaliser, and deterministic Markdown renderer so the displayed wiring table matches exactly what was checked).

## Next Step
Proceed to **Phase 3: Deterministic Checks** (`src/lib/review-board/deterministic-checks.ts`).
