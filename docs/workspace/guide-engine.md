# InnovativeyoU Guide Engine (`src/lib/quality/` + `src/lib/guides/` + `src/lib/reliability/`)

## Pipeline
1. **Blueprint matching** (`src/lib/quality/blueprints.ts`) — 5 carefully authored `draft` blueprints (ESP32 + TB6612FNG RC car, ESP32 + L298N RC car, Arduino Uno obstacle-avoiding robot, 2-sensor line follower, ESP32 weather station). Only human-reviewed blueprints marked `status: "verified"` may carry the "Verified blueprint" badge.
2. **Silent self-healing** (`src/lib/reliability/auto-fixer.ts` + `src/lib/review-board/pipeline.ts`) — auto-fixes SKUs, pin aliases, missing common GND, missing MCU VIN power supply link, and standard cautions *before* checks and reviewers run.
3. **Smarter deterministic checks** (`src/lib/quality/checks.ts` + `src/lib/review-board/deterministic-checks.ts`):
   - Signal-direction-aware logic levels (ESP32 3.3V output -> L298N 5V input is OK).
   - Power-path completeness (`power_path`).
   - Unsupported hardware claims check (`optical isolation` on L298N).
   - RC vehicle promise-vs-content check (steering, PWM, failsafe, placeholder password).
   - Consolidated warning lines (6 repeated unverified notices -> 1 clean line).
4. **Code formatting** (`src/lib/quality/code-formatter.ts`) — normalises 2-space indentation, adds line numbers, and verifies balanced braces.
5. **4-Tier PDF Fallback + Linter** (`src/lib/reliability/pdf-fallback.ts`, `src/lib/quality/pdf-linter.ts`) — Tier A (full PDF) -> Tier B (wiring-table fallback) -> Tier C (simplified `pdf-lib` PDF) -> Tier D (Markdown file).

## How to Add a Blueprint
1. Add a new `ProjectBlueprint` entry to `BLUEPRINT_LIBRARY` in `src/lib/quality/blueprints.ts` with `status: "draft"`.
2. Include real part IDs, a complete power tree, wiring table, failsafe firmware template, test plan, cautions, and troubleshooting.
3. Verify it in `tests/unit/guide-quality.test.ts`.
4. Only after human bench verification may an admin set `status: "verified"`, `reviewedBy`, and `reviewedAt`.
