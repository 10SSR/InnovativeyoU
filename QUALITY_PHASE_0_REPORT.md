# Phase 0 Report — Reproduce Defects & Codebase Audit

## Date
2026-12-28

## Defect-to-Code Root Cause Mapping

| Evidence Page / Location | Defect Observed | Exact Code Location & Root Cause |
|---|---|---|
| Chat ("DODGE CHALLENGER", 24.2s) | Paused answer asking user to tap "Try again"; false positive logic-level error on ESP32 3.3V output -> L298N input | `src/lib/review-board/pipeline.ts` lacks simplify round, blueprint fallback, and transient retry with backoff/jitter. `src/components/ai/review-board-badge.tsx` line 149 renders "Try again" for `isBlocked`. `src/lib/guides/validate.ts` lacks signal-direction-aware logic level checking. |
| PDF Page 2 | Raw dump of internal validator output repeated 6 times | `src/lib/guides/pdf-renderer.tsx` lines 489–496 prints `VALIDATION WARNINGS` raw; `src/lib/guides/validate.ts` line 260 emits one warning per part instead of consolidating. |
| PDF Page 2 | False claim: L298N "drives the motors with optical isolation" | `src/lib/guides/pdf-renderer.tsx` renders AI free-text `p.role` directly; `src/lib/quality/checks.ts` only warns instead of removing/replacing unsupported claims. |
| PDF Page 2 | "Our catalogue" column shows only generic status without SKU/price/link/availability | `src/lib/guides/pdf-renderer.tsx` lines 450–454 ignores `SHOW_PRICES` env flag (must default off) and does not show structured availability or spec. |
| PDF Page 3 | Wiring table uses internal IDs (`batt`, `l298n`, `shifter`, `esp32`), labels motor outputs as "signal", strands "Finished wiring" heading | `src/lib/guides/pdf-renderer.tsx` lines 536–549 renders raw `w.fromPart`/`w.toPart` without resolving part IDs to human names, defaults role to `"signal"`, and lacks `minPresenceAhead`/`wrap={false}` keep-with-next protection. |
| PDF Pages 3 & 4 | ESP32 has no power path (5V goes only to level shifter) | `src/lib/guides/validate.ts` does not call `checkPowerPathCompleteness`. `autoFixStructuredDraft` only fixes `StructuredDraft`, not `Guide`. |
| PDF Pages 4, 7, 8 | Unreadable wiring diagrams: overlapping wires through boxes, truncated labels, text over text on battery/switch, heavy yellow outlines | `src/lib/guides/diagrams/scene.ts` truncates names (`slice(0, 22)`) and pins (`slice(0, 14)`/`slice(0, 10)`), uses fixed narrow box widths, draws thick `#FDE047` `strokeWidth: 7.5` over wires, places legend at `maxTopBottom + 24` colliding with power boxes at `maxTopBottom + 36`, routes wires naively without orthogonal channel spacing or junction dots, and prints unverified-pinout text on the box header. |
| PDF Pages 5, 6, 9, 10 | Empty placeholder diagrams ("Mechanical assembly", "Block diagram") with wrong caption | `src/lib/guides/diagrams/scene.ts` uses wrong caption `"After step N: this is how your wiring looks now."` in `buildLayoutOrFlowScene` and `buildSignalScene` and falls back to empty placeholder boxes. |
| PDF Pages 5–10 | One short step per page (~70% blank) | `src/lib/guides/pdf-renderer.tsx` forces a `<Page>` per step unconditionally. |
| PDF Pages 11 & 12 | Code lost indentation, no line numbers/highlighting, 2-line overflow page; RC code lacks steering/PWM/failsafe | `src/lib/guides/pdf-renderer.tsx` renders raw `<Text>{block.content}</Text>` without `formatCodeForPdf`, line numbers, or highlighting, and forces a separate `<Page>` for Code. |
| PDF Page 14 | Overlapping unreadable text in "Summary: mistakes, cautions and techniques" | `src/lib/guides/pdf-renderer.tsx` lines 645–665 mixes `colBox` (`flex: 1`) with `{ flex: 0 }` override in a column container inside `@react-pdf/renderer`. |
| PDF Page 1 | Empty cover with generic purple square instead of logo | `src/lib/guides/pdf-renderer.tsx` lines 78–83 & 401 draws a `#6366F1` square instead of `public/images/logo.png` and lacks rich key-facts grid / hero metadata. |

## "Tap Try again" / "paused this answer" Inventory
Search across `src/` found:
- `src/components/ai/review-board-badge.tsx:149` — renders `"Try again"` button when `isBlocked`.
- `src/app/api/ai/chat/route.ts:44` — `SAFETY_THROTTLE_MESSAGE` asks user to try again.
- `src/app/api/guides/route.ts:84` — error response phrasing.
- No remaining occurrences of `"I paused this answer"` or `"I'll rebuild it with these fixes applied"`.

## Baseline Test Run
Command: `npx vitest run tests/unit/guide-quality.test.ts tests/unit/reliability.test.ts tests/unit/review-board.test.ts tests/unit/guides-part-a.test.ts`
- `guide-quality.test.ts`: **8/8 passed**
- `guides-part-a.test.ts`: **10/10 passed**
- `reliability.test.ts` & `review-board.test.ts`: failed to import due to `server-only` mock missing when run under vitest node environment (will check/fix test-level import resolution or add `server-only` alias in vitest if needed — note: will NOT weaken any test).

## Prompts Verified via Existing Blueprints / Fixtures
Target prompts mapped for regression suite in Phase 7:
1. "Muscle-car style wireless RC vehicle (ESP32 web and gamepad control)"
2. "DODGE CHALLENGER RC CAR"
3. "F1 RC CAR"
4. "obstacle avoiding robot with Arduino Uno"
5. "line follower with two IR sensors"
6. "quadcopter with ESP32"
