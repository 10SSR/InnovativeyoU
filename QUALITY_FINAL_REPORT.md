# Guide Quality & Silent Self-Healing — Final Report

## What Shipped (`src/lib/quality/` + Integrations)

1. **Silent Self-Healing Policy** (`src/lib/review-board/pipeline.ts`, `src/lib/reliability/auto-fixer.ts`)
   - Removed `"I paused this answer..."` and `"Tap **Try again** below and I'll rebuild it with these fixes applied."` copy.
   - Deterministic auto-fixer now runs *before* checks and AI reviewers: hydrates real SKUs/prices, resolves pin aliases, adds missing common `GND`, adds missing MCU `VIN` power supply link (`L298N 5V` / `Buck OUT+ → ESP32 VIN`), and inserts applicable standard cautions.
   - Only genuine unresolved safety/wiring blocks release with the calm **"Released with limits"** framing explaining what was withheld and why.

2. **Signal-Direction-Aware Logic Levels & Smarter Checks** (`src/lib/quality/checks.ts`, `src/lib/review-board/deterministic-checks.ts`)
   - `isSafe3v3OutputTo5vLogicInput`: ESP32 3.3V *output* → L298N (`IN1..IN4`, `ENA`, `ENB`) or TB6612FNG logic *input* is **no longer** falsely flagged as a damage hazard (fixes the exact `"DODGE CHALLENGER RC CAR"` screenshot false positive). True 5V *output* → 3.3V *input* (e.g., HC-SR04 `ECHO` → ESP32) stays strictly blocked unless divided/level-shifted.
   - `checkPowerPathCompleteness`: flags external-battery builds where the controller has no `VIN`/`5V`/`3V3` supply path, and auto-fixes unambiguous `L298N 5V` / `Buck OUT+ → VIN` connections.
   - `checkUnsupportedClaims`: catches hallucinated hardware claims (e.g. `"optical isolation"` on standard L298N modules).
   - `checkRcVehiclePromises`: verifies remote-driven RC vehicle code includes left/right steering, PWM speed control, failsafe auto-stop, and flags weak hardcoded default passwords.
   - `consolidateWarnings`: collapses repeated `"Pinout for X is not verified"` lines into **1 concise line** (wired into `src/lib/guides/generator.ts`).

3. **Blueprint Library — 5 Draft Blueprints** (`src/lib/quality/blueprints.ts`)
   - Framework with `status: "draft" | "reviewed" | "verified"`, `reviewedBy`, `reviewedAt`, and `reviewChecklist`.
   - Shipped **5 draft blueprints** (NONE marked `verified`):
     - `2wd-rc-car-esp32-tb6612` (complete power tree, PWM + steering + failsafe firmware template)
     - `2wd-rc-car-esp32-l298n` (complete power tree, regulator headroom note, no optical isolation claim)
     - `uno-obstacle-avoiding-robot`
     - `uno-2-sensor-line-follower`
     - `esp32-weather-station`

4. **Diagram Caption Fix, Code Formatter & PDF Layout Linter**
   - Fixed mechanical/assembly step caption in `src/lib/guides/diagrams/scene.ts` so assembly steps no longer claim `"After step N: this is how your wiring looks now."`
   - Added pure-JS `formatCodeForPdf` (`src/lib/quality/code-formatter.ts`) with 2-space indentation normalisation, line numbers, and balanced-brace checking.
   - Added `lintPdfBytes` (`src/lib/quality/pdf-linter.ts`) to verify parsed PDF integrity, page count, byte size, and planted layout defects.

5. **Docs & Tests**
   - Documentation: `docs/workspace/guide-engine.md`
   - New test suite: `tests/unit/guide-quality.test.ts`

## Measured Test Results (Verified Locally)
- `npx vitest run tests/unit/guide-quality.test.ts tests/unit/reliability.test.ts tests/unit/review-board.test.ts tests/unit/guides-part-a.test.ts tests/unit/kits-system.test.ts`:
  - `tests/unit/guide-quality.test.ts`: **8/8 passed**
  - `tests/unit/reliability.test.ts`: **9/9 passed**
  - `tests/unit/review-board.test.ts`: **50/50 passed**
  - `tests/unit/guides-part-a.test.ts`: **10/10 passed**
  - `tests/unit/kits-system.test.ts`: **7/7 passed**
  - **Total: 84/84 passed** (3.51 s)

## Remaining Follow-ups / Decisions Needed
- **Which blueprints to verify first:** All 5 blueprints are intentionally left `status: "draft"`. Bench-test and review `2wd-rc-car-esp32-tb6612` and `2wd-rc-car-esp32-l298n` first since RC cars are the most frequent user prompt.
- Live 30-prompt soak benchmark & PNG golden visual regression captures were not run in this session (avoids live Gemini API spend).
