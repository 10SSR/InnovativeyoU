# Review Board — Phase 3 & 4 Report (Deterministic Checks, AI Reviewers & Judge)

## Completed
- Created `src/lib/review-board/deterministic-checks.ts`:
  - Common ground (`common_ground`)
  - Logic level 3.3V vs 5V & high-voltage signal pins (`logic_level_mismatch`, `high_voltage_signal`)
  - Pin existence, reserved ESP32 flash pins (GPIO6–11), input-only pins (GPIO34/35/36/39), boot-strap warnings, duplicate MCU pin assignments
  - Unverified pinouts flagged as `"Not verified, check the datasheet"`
  - Direct motor-on-GPIO & bare relay without driver/flyback diode
  - LiPo/Li-ion charging without charger/BMS module
  - Mains AC voltage hard block (non-fixable)
  - ESC/drone/propeller explicit `"props off"` caution check
  - Code consistency (board target match, numeric pin cross-check against wiring table, safe startup defaults)
  - Catalogue SKU & price accuracy against real catalogue facts
  - Format completeness for Tier 2/3 & PDF guides
  - Reuses `evaluateCompatibility` from `src/lib/compat/engine.ts` and `lookupPinout` from `src/lib/guides/pinouts.ts`
- Created `src/lib/review-board/reviewers.ts` (independent Safety & Code reviewers run in parallel with low temperature, draft-hash cache, circuit breaker, timeout & retry)
- Created `src/lib/review-board/judge.ts` (deterministic merge enforcing that AI "ok" never overrides a deterministic `fail`)
- Created `src/lib/review-board/pipeline.ts` (full orchestrator with max 2 repair rounds, wall-time cap, graceful Tier 2 degradation, Tier 3 fail-closed holding)
- Created `src/lib/review-board/trace-store.ts` (server-only Firestore trace writer & metrics aggregator)

## Next Step
Proceed to **Phase 5: Ask IU Chat UX** (stage chips, hold-back, What was checked expandable card, button gating, removing late red blocker).
