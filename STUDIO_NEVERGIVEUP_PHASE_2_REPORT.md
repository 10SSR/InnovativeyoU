# STUDIO_NEVERGIVEUP_PHASE_2_REPORT

## Goal
Increase first-attempt Planner success rate and salvage individual bad items without spending extra AI calls.

## Changes Made
1. **Constraint-informed prompt** ([planner.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner.ts)):
   - Injects the detected archetype, required roles, part-count limit (18 default / 12 simplified), allowed enum values, and full library summary with dimensions.
   - Explicitly instructs the model to never invent `libraryKey` values and to handle brand-style ideas, short phrasing, mixed case, and typos without blocking.
2. **Dynamic enum structured output** ([spec-schema.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/spec-schema.ts)):
   - `getPlannerResponseJsonSchema(libraryKeys)` and `getSimplifiedPlannerResponseJsonSchema(libraryKeys)` inject dynamic `libraryKey` enums built from `STUDIO_PARTS_LIBRARY` while stripping FSM-heavy bounds so Gemini stays free of 400 `"too many states"` errors.
   - Cached in memory by schema variant.
3. **Truncation safety** ([gemini-utils.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/gemini-utils.ts)):
   - Raised `maxOutputTokens` from `4096` to `8192` on primary/repair calls.
   - Added `repairTruncatedJson()` and `extractJsonObjectWithRepair()`: closes open strings, strips dangling trailing keys/commas, drops incomplete trailing elements, and balances braces/brackets deterministically before spending another model call.
4. **Per-item salvage instead of reject** ([spec-normalizer.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/spec-normalizer.ts)):
   - Added `salvageSpecItems()` which:
     - Turns unknown `libraryKey` values into generic primitives (`box`/`plate`/`cylinder`/`tube`/`sphere`) keeping the original name in label/notes.
     - Clamps out-of-range sizes (`[1, 2000]`), positions (`[-5000, 5000]`), and rotations (`[-3600, 3600]`) with assumption notes.
     - Deduplicates duplicate part IDs.
     - Caps part count by role priority (`structure > controller > driver > power > actuator > sensor > ...`) and drops extras with an assumption note.
     - Drops invalid individual connections and animations with notes.
   - Expanded `CONNECTION_TYPE_ALIASES` with `mounts`, `attach`, `attached`.
5. **Caching & parallelism** ([planner.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner.ts)):
   - Cached library keys list and prompt summary in module memory.
   - Runs archetype classification and library asset retrieval in parallel via `Promise.all`.

## Gate Status
- Truncated JSON test: **PASS** (1 AI call only, zero extra calls).
- 70-part + unknown key + out-of-range size salvage test: **PASS** (kept 60 prioritized parts, converted unknown key to generic shape keeping original label, clamped sizes).
- Dynamic enum schema test: **PASS** (contains library keys, free of banned FSM-heavy bounds).
