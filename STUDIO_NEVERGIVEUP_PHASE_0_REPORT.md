# STUDIO_NEVERGIVEUP_PHASE_0_REPORT

## 1. Exact Source of the "Simplify the idea" Bug

The error message shown to users originates from two places:
- **Server**: `PlannerValidationError` in [planner.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner.ts#L71):
  > `"I couldn't turn that idea into a clean concept drawing yet. Try again or simplify the idea with fewer parts."`
- **Client UI**:
  - [concept-studio-landing.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/concept-studio-landing.tsx#L232-L243): renders **"Try again"** and **"Simplify the idea"** buttons on any non-2xx planner response.
  - [studio-project-client.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/studio-project-client.tsx#L730-L736): renders **"Simplify the design"** on build failure.

Also in [planner.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner.ts#L341):
> `"The concept planner timed out. Please try again or simplify the idea."`

## 2. Live Trace & Ledger Check

A read-only diagnostic script queried Firestore collections `studioUsage` and `studioProjects` using the configured Firebase Admin credentials (no secrets printed):
- **`GEMINI_API_KEY` in local `.env.local`**: not set (`geminiKeySet: false`).
- **Firestore read result**: `8 RESOURCE_EXHAUSTED: Quota exceeded.` — live `studioUsage` and `studioProjects` records could not be read from this environment due to Firestore daily quota exhaustion.
- **Missing trace storage identified**: Previously, [storage.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/storage.ts) only logged `studioUsage` rows with a 120-char truncated `errorCode`. It did **not** persist each planner attempt's input, raw output, normalised output, or full validation errors.
- **Fix applied in Phase 0**: Added server-side [planner-traces.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner-traces.ts) storing per-attempt input summary, raw output, normalised output, validation errors, ladder step, latency, token counts, and outcome in an in-memory ring buffer + best-effort Firestore `studioPlannerTraces` collection.

## 3. Historically Documented Failing Idea & Validation Errors

From [STUDIO_PLANNER_FIX_REPORT.md](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/STUDIO_PLANNER_FIX_REPORT.md):
- **Failing idea**: `"F1 STYLED RC CAR"`
- **Actual validation error**:
  > `Planner returned an invalid spec: connections.3.type: Invalid option: expected one of "screw"|"glue"|"wire"|"snap"|"slot"; ...`
- **Second documented failure**:
  > HTTP 400 from Gemini: `"The specified schema produces a constraint that has too many states for serving"` (caused by un-stripped `minLength`/`maxLength`/`pattern`/`minItems`/`maxItems`/`minimum`/`maximum`/`const` bounds in the Zod-generated JSON schema).

## 4. Root-Cause Audit: Why the Planner Still Fails Today

| Rank | Failure Stage / Cause | Where in Code | Current Behavior | Impact |
| --- | --- | --- | --- | --- |
| 1 | **No fallback ladder after repair exhaustion** | `planner.ts` | Throws `PlannerValidationError` (422) after 2 repair attempts | Immediately hands failure back to user with "Simplify the idea" |
| 2 | **Unknown `libraryKey` rejects entire spec** | `spec-schema.ts`, `spec-normalizer.ts` | `validateDesignSpec` and `tryPartialSalvage` both reject the whole spec if even 1 part uses an invented key (e.g. `oled_display`, `water_pump`, `soil_moisture_sensor`, `dht22`, `stepper_motor`) | Very high failure rate on non-car/non-drone ideas (plant watering, weather station, etc.) |
| 3 | **No dynamic `libraryKey` enum in structured output** | `spec-schema.ts` | `libraryKey` is unconstrained `z.string()` in the Gemini schema | Model freely invents keys not in `STUDIO_PARTS_LIBRARY` |
| 4 | **No JSON truncation repair** | `gemini-utils.ts` | `extractJsonObject()` throws on truncated JSON (`maxOutputTokens: 4096`) | Skips repair loop completely and returns HTTP 500 |
| 5 | **Out-of-range size / >60 parts rejects whole spec** | `spec-schema.ts` | Sizes `< 1` or `> 2000` mm or `> 60` parts fail validation outright | One tiny screw (`0.5 mm`) or large car body sinks the entire design |
| 6 | **Missing `self_balancing` archetype** | `archetypes.ts` | Only 7 specific archetypes + `generic` exist | `"self-balancing robot"` had no dedicated deterministic fallback |
| 7 | **AI timeout / unavailable / missing key throws** | `planner.ts` | Throws `StudioUnavailableError` (503) instead of falling back | Leaves user with an error screen instead of a working concept |
| 8 | **Nonsense / greeting input returns HTTP 422** | `plan/route.ts` | `PlannerNeedsMoreInfoError` returned as 422 | Treated as an error status rather than a friendly conversational reply |

## 5. Reproduction Matrix Across the 10 Required Ideas (Pre-Fix)

Current archetype detection and failure risk analysis before Phase 1 changes:

| # | Idea | Detected Archetype (Before) | Risk of Unknown Library Keys / Failure (Before) |
| --- | --- | --- | --- |
| 1 | `F1 styled RC car` | `rc_car` | Medium (aerodynamics/spoiler/diffuser keys; historical failure) |
| 2 | `Dodge Challenger RC car` | `rc_car` | Medium (brand-styled body parts; regex only caught `car`) |
| 3 | `quadcopter drone with ESP32` | `quadcopter` | Low-Medium (21 drone parts exist, but custom stack parts risk failure) |
| 4 | `obstacle-avoiding robot car` | `rover_4wd` | Low (well-covered by core library) |
| 5 | `robot arm with 3 servos` | `robot_arm_2dof_3dof` | Low-Medium (wrist/base/link naming slips) |
| 6 | `smart plant watering system` | `generic` | **High** (no `soil_moisture_sensor`, `water_pump`, `relay`, `tube` mapping) |
| 7 | `hexapod walker` | `hexapod_basic` | **High** (18+ servos + 18+ leg links risks truncation at 4096 tokens & part limits) |
| 8 | `self-balancing robot` | `generic` (**missing archetype**) | High (no `self_balancing` archetype fallback) |
| 9 | `weather station with ESP32 and OLED` | `generic` | **High** (no `oled_display`, `dht22`/`bme280` keys in library) |
| 10 | `line follower with PID` | `line_follower` | Low (core parts exist) |

## 6. Gate Check

Phase 0 adds [planner-traces.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner-traces.ts) (pure server-side utility) and completes root-cause analysis. Proceeding immediately to **Phase 1: Fallback Ladder**.
