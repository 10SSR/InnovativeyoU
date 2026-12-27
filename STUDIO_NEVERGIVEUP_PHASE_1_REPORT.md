# STUDIO_NEVERGIVEUP_PHASE_1_REPORT

## Goal
Replace "ask the user to simplify" with an automatic 5-step silent fallback ladder that always returns a valid `DesignSpec` for any buildable idea.

## Changes Made
1. **[planner.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner.ts)**:
   - Implemented the silent 5-step fallback ladder:
     1. **Primary + Normalise** (`primary` / `normalise`)
     2. **Repair with exact plain-language errors** (max 2 rounds, `repair`)
     3. **Auto-simplify AI call** (`auto_simplify`, max 12 parts, no animations, essential connections only, smaller schema)
     4. **Deterministic archetype build** (`archetype_fallback`, zero AI calls)
     5. **Generic concept spec** (`generic_fallback`, zero AI calls, always valid)
   - Every fallback appends an honest assumption note to `spec.assumptions` and returns `ladderStep`, `fallbackUsed`, `referenceId`, `traceId`, and `archetypeId`.
   - Even when `GEMINI_API_KEY` is missing or all AI calls fail/time out, Steps 4 & 5 still return a valid concept spec.
2. **[archetypes.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/archetypes.ts)**:
   - Added the `self_balancing` archetype (twin-deck frame, MPU6050 IMU, 2 wheels, 2 motors, L298N, ESP32, 18650 battery pack, balance sway animation).
   - Added `buildGenericConceptSpec(idea, opts)` for Step 5: parses dimensions from the idea (e.g. `250x160mm`), picks controller/battery, and creates labelled placeholder modules for recognized hardware nouns.
   - Extended `detectArchetypeFromIdea()` for brand-style ideas (`Dodge Challenger`, `Audi R8`, `Batmobile`, `Tesla Cybertruck`, `F1`, etc.) and common typos.
3. **[spec-schema.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/spec-schema.ts)**:
   - Added `getSimplifiedPlannerResponseJsonSchema(libraryKeys?)` for Step 3.
4. **[storage.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/storage.ts)** & **[admin-metrics.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/admin-metrics.ts)**:
   - Added `"planner-simplify"` to `StudioUsageStage` and `RawUsageEntry.stage`.
5. **API routes**:
   - Updated [plan/route.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/api/studio/plan/route.ts), [projects/route.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/api/studio/projects/route.ts), and [revise/route.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/api/studio/projects/%5Bid%5D/revise/route.ts) to return `ladderStep`, `fallbackUsed`, `referenceId`, `archetypeId`, and accept `upgradeFromSpec`.
6. **UI**:
   - Removed **"Simplify the idea"** and **"Try again"** from [concept-studio-landing.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/concept-studio-landing.tsx) and removed **"Simplify the design"** from [studio-project-client.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/studio-project-client.tsx).
   - Added stage progress text while planning, a calm **"What I assumed"** list with a **"Make it more detailed"** button, and a single infrastructure-error Retry card with `REF-...` reference ID.

## Gate Status
- ESLint: **PASS** (0 errors, 0 warnings on changed files)
- Unit tests: **PASS** (49/49 across 8 Studio test files)
- All 10 required ideas return valid specs even with all AI calls failing.
