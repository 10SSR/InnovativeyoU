# InnovativeyoU Guide Engine (`src/lib/quality/` + `src/lib/guides/` + `src/lib/reliability/`)

## Pipeline
1. **Blueprint matching** (`src/lib/quality/blueprints.ts`) — 5 carefully authored `draft` blueprints (ESP32 + TB6612FNG RC car, ESP32 + L298N RC car, Arduino Uno obstacle-avoiding robot, 2-sensor line follower, ESP32 weather station). Reviewed at `/admin/blueprints`. Only human-reviewed blueprints marked `status: "verified"` may carry the "Verified blueprint" badge.
2. **Silent self-healing** (`src/lib/reliability/auto-fixer.ts`, `src/lib/review-board/pipeline.ts`, `src/lib/review-board/circuit-breaker.ts`) — exponential backoff + jitter retries (up to 3), deterministic auto-fixes (SKUs, pin aliases, missing common GND, missing MCU VIN power supply link, standard cautions, stripping unsupported `"optical isolation"` claims), up to 2 AI repair rounds, 1 simplify round, and blueprint fallback.
3. **Smarter deterministic checks** (`src/lib/quality/checks.ts`, `src/lib/review-board/deterministic-checks.ts`, `src/lib/guides/validate.ts`):
   - Signal-direction-aware logic levels (ESP32 3.3V output -> L298N/TB6612FNG input is OK).
   - Power-path completeness (`power_path`) and regulator headroom notes (`regulator_headroom`).
   - Unsupported hardware claims check & sanitizer (`optical isolation` on L298N).
   - RC vehicle promise-vs-content check (steering, PWM, failsafe, placeholder password).
   - Balanced-brace code check and consolidated warning lines (max 6 lines).
4. **Diagram engine** (`src/lib/guides/diagrams/scene.ts`) — auto-sized boxes (zero truncation), orthogonal channel routing, junction dots, soft yellow halo behind new wires, legend strictly below power boxes, accurate captions, and instruction-derived visuals instead of empty placeholder boxes.
5. **Flow-packed PDF & Linter** (`src/lib/guides/pdf-renderer.tsx`, `src/lib/reliability/pdf-fallback.ts`, `src/lib/quality/pdf-linter.ts`) — real logo cover, `SHOW_PRICES`-gated pricing, "Checked by InnovativeyoU" panel, human-readable wiring table with checkboxes, line-numbered indented syntax-tinted code, non-overlapping two-column Summary, and automated lint gate triggering Tier C fallback on failure.

## How to Add a Blueprint
1. Add a new `ProjectBlueprint` entry to `BLUEPRINT_LIBRARY` in `src/lib/quality/blueprints.ts` with `status: "draft"`.
2. Include real part IDs, a complete power tree, wiring table, failsafe firmware template, test plan, cautions, and troubleshooting.
3. Verify it in `tests/unit/guide-quality.test.ts`.
4. Only after human bench verification may an admin set `status: "verified"`, `reviewedBy`, and `reviewedAt`.
