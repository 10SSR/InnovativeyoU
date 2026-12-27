# Phase 2 Report — Smarter, More Accurate Checks

## Implemented Changes
1. **Signal-Direction-Aware Logic Levels in `src/lib/guides/validate.ts`**
   - Wired `isSafe3v3OutputTo5vLogicInput()` into `validateGuide()` so ESP32 3.3V *outputs* driving L298N (`IN1..IN4`, `ENA`, `ENB`) or TB6612FNG logic *inputs* are no longer falsely blocked.
   - True 5V *outputs* (e.g., HC-SR04 `ECHO`) into 3.3V-only pins remain strictly blocked unless divided or level-shifted.
2. **Power-Path Completeness in `src/lib/guides/validate.ts`**
   - Added power-path verification for external-battery builds flagging any controller without an explicit `VIN`/`5V`/`3V3` supply connection.
3. **Unsupported Claims Sanitizer & Check** (`src/lib/quality/checks.ts`, `src/lib/reliability/auto-fixer.ts`)
   - Added `sanitizeUnsupportedClaims()` to remove `"optical isolation"` claims on standard L298N modules in both `answerMarkdown` and `parts[].role`.
   - Wired unsupported-claim notice into `validateGuide()`.
4. **Regulator Headroom Check** (`src/lib/quality/checks.ts`, `src/lib/review-board/deterministic-checks.ts`)
   - Added `checkRegulatorHeadroom()` emitting an unverified datasheet notice (`verified: false`, "check the datasheet") when an L298N module is paired with a 2S pack near empty.
5. **Balanced-Brace Code Check** (`src/lib/review-board/deterministic-checks.ts`)
   - Reused `formatCodeForPdf().balancedBraces` on C/C++/Arduino/JS code blocks to flag unbalanced braces before release.
6. **Consolidated Warnings** (`src/lib/guides/validate.ts`)
   - `validateGuide()` now passes all warnings through `consolidateWarnings(warnings, 6)`, collapsing repeated unverified-pinout notices into a single clean line.
