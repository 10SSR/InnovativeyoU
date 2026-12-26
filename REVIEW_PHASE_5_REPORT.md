# Review Board — Phase 5 Report (Ask IU Chat UX)

## Completed
- Created `src/lib/review-board/drafter.ts` to produce schema-validated `StructuredDraft` JSON via Gemini (`DRAFTER_MODEL`) and support targeted repair passes.
- Created `src/components/ai/review-board-badge.tsx`:
  - `ReviewStageChips`: real live stage chips (`Understanding`, `Drafting`, `Checking wiring`, `Reviewing safety`, `Finalising`) shown while the draft is held back.
  - `ReviewBoardSummary`: status pill (`Checked`, `Fixed after checking`, `Couldn't verify`), tap-to-expand **What was checked** panel, elapsed time, prominent Tier 3 **Important Cautions** block, degraded notice when AI review is unavailable, and retry button on blocked responses.
- Updated `src/app/api/ai/chat/route.ts`:
  - Triages every request conservatively.
  - Tier 0 & 1 keep fast direct streaming.
  - Tier 2 & 3 hold back the final answer until the Review Board Judge releases it, streaming only real stage chips while checking.
  - Guest 5-free-question quota logic is untouched; review calls do not consume user questions.
  - Persists pipeline traces to `review_board_traces` asynchronously.
- Updated `src/components/ai/assistant-panel.tsx`:
  - Handles `stage` and `review` NDJSON events.
  - Renders `ReviewStageChips` and `ReviewBoardSummary`.
  - Gates **Create PDF guide** and **Save to Project** buttons so they do NOT appear on blocked (`outcome === "blocked"`) answers.

## Next Step
Proceed to **Phase 6: PDF Guide Pipeline Integration** and **Phase 7: Trace Logging, Firestore Rules & Admin Page**.
