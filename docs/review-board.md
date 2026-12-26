# Review Board (`src/lib/review-board/`)

Ask IU checks its own work **before** releasing Tier 2 and Tier 3 answers to the user. The same shared library also runs whole-document checks in the PDF guide pipeline and can be reused by the 3D Concept Studio.

## Pipeline Architecture

```
User message
  -> TRIAGE (conservative rules -> Tier 0 / 1 / 2 / 3)
  -> DRAFTER (structured JSON draft, hidden from user)
  -> DETERMINISTIC CHECKS (programmatic rules; always win)
  -> AI REVIEWERS (Safety + Code, parallel, cached, circuit-broken)
  -> JUDGE (deterministic merge: PASS / FIX / BLOCK)
  -> REPAIR LOOP (max 2 rounds with precise issue list)
  -> RELEASE (rendered Markdown + "What was checked" summary)
```

## Environment Variables (No Hardcoded Models)
- `DRAFTER_MODEL` (defaults to `GEMINI_MODEL`)
- `SAFETY_REVIEWER_MODEL` (defaults to `GEMINI_DEGRADED_MODEL` or `GEMINI_MODEL`)
- `CODE_REVIEWER_MODEL`
- `JUDGE_MODEL`
- `TRIAGE_MODEL`
- `REVIEW_BOARD_MAX_REPAIR_ROUNDS` (capped at `2`)
- `REVIEW_BOARD_CALL_TIMEOUT_MS` (default `15000`)
- `REVIEW_BOARD_WALL_TIME_MS` (default `55000`)
- `REVIEW_BOARD_CB_THRESHOLD` / `REVIEW_BOARD_CB_RESET_MS`

## How to Add a Deterministic Check
1. Open `src/lib/review-board/deterministic-checks.ts`.
2. Add your rule check pushing a `DeterministicCheckResult`:
   - `id`, `label`, `status` (`pass | warn | fail | skipped`), `explanation`, `fixHint`, `autoFixable`.
   - Set `autoFixable: false` only for hard policy/safety refusals (like DIY mains wiring).
3. Add at least one `pass` and one `fail` case in `evals/review-board/cases.ts`.
4. Run `npx vitest run tests/unit/review-board.test.ts`.

## How to Add an AI Reviewer
1. Add the reviewer key/system prompt in `src/lib/review-board/reviewers.ts`.
2. Add its env var name to `src/lib/review-board/config.ts`.
3. Include it in `Promise.all([...])` inside `runAiReviewers`.
4. `runJudge` automatically merges any returned `high`/`medium`/`low` issues without ever letting an AI `"ok"` override a deterministic `"fail"`.

## Observability & Admin
- Server-only traces are written to `review_board_traces` (admin-readable only via `firestore.rules`).
- View measured metrics at `/admin/review-board`.
