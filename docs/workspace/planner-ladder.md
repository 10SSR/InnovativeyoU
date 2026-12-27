# Concept Studio Planner Fallback Ladder

The Concept Studio Planner never asks the user to "simplify the idea" or shows raw schema errors. For every buildable idea, the server walks a silent 5-step fallback ladder and stops at the first step that produces a valid `DesignSpec`:

```text
User idea
  │
  ├─► Clarity pre-check (idea-classifier.ts)
  │     └─ Nonsense / greeting ("asdf", "hi") ──► Friendly conversational reply + 3 tappable examples (HTTP 200)
  │
  ├─► Step 1: Primary AI call + Truncation repair + Normalise
  │     ├─ Constraint-informed prompt with detected archetype, required roles, library keys & dimensions
  │     ├─ Structured output JSON schema with dynamic enums (library keys, roles, connection types)
  │     ├─ Deterministic truncated-JSON repair before spending another model call
  │     └─ Alias normalisation (connection types, roles, animation kinds, numeric strings, cm/m slips, duplicate IDs)
  │
  ├─► Step 2: Repair with exact errors (max 2 rounds)
  │     └─ Sends plain-language validation errors back to the Planner at low temperature (0.1)
  │
  ├─► Per-item Salvage (before spending auto-simplify)
  │     ├─ Unknown libraryKey → generic primitive ("box"/"plate"/"cylinder"/"tube"/"sphere") with original label kept
  │     ├─ Out-of-range sizes/positions/rotations → clamped with assumption note
  │     ├─ > 60 parts → kept by role priority (structure > controller > driver > power > actuator > sensor > ...)
  │     └─ Invalid connections / animations → dropped individually with assumption note
  │
  ├─► Step 3: Auto-Simplify AI call
  │     └─ Smaller schema (max 12 parts, no animations, essential connections only). Original wording kept as subtitle.
  │
  ├─► Step 4: Deterministic Archetype Build (zero AI calls)
  │     └─ Generates a complete parametric spec for the detected archetype:
  │        quadcopter, rc_car, rover_4wd, line_follower, robot_arm_2dof_3dof,
  │        pan_tilt_camera, self_balancing, hexapod_basic
  │
  └─► Step 5: Generic Concept Spec (zero AI calls, always valid)
        └─ Base plate + body block (sized from any numbers in the idea) + controller + battery
           + labelled placeholder modules for every recognizable hardware noun mentioned.
```

## User-Facing Behavior

- Every fallback appends honest notes to `spec.assumptions`, shown under **"What I assumed"** alongside a **"Make it more detailed"** button (`upgradeFromSpec: true`).
- The **"Simplify the idea"** and **"Try again"** buttons are removed from the planning flow.
- Only true infrastructure errors (e.g. network offline) show a calm Retry card with a `REF-...` reference ID.
- Brand-style ideas (`"F1 styled RC car"`, `"Dodge Challenger RC car"`, `"Batmobile"`, `"Audi R8"`) are never blocked; generic body shapes are used and the phrase is kept as subtitle/title.
- All parts keep `verified: false` unless truly verified, and the label **"Concept model. Sizes are approximate."** remains visible.

## Server-Side Traces

Every attempt is recorded in [planner-traces.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner-traces.ts):
- Input summary, raw output, normalised output, validation errors, ladder step, archetype, latency, token counts, outcome.
- Stored in an in-memory ring buffer (100 entries) plus best-effort Firestore `studioPlannerTraces` writes.

## How to Add a New Archetype

1. **Add the ID** to `ArchetypeId` in [archetypes.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/archetypes.ts).
2. **Add its definition** to `ARCHETYPES`:
   - `name`, `description`, `requiredRoles`, `params` (numeric sliders with `min`/`max`/`step`/`defaultValue`), and `disallowedLibraryKeys`.
3. **Add keyword rules** to `detectArchetypeFromIdea(idea)` (include common typos and brand-style phrasing).
4. **Add the parametric generator branch** in `generateArchetypeSpec(archetypeId, rawParams, opts)`:
   - Return valid `parts`, `connections`, `animations`, `mates`, and honest `assumptions` (`"Concept model. Sizes are approximate."`).
   - Only use keys present in `STUDIO_PARTS_LIBRARY` (or generic primitives with `generic: true`).
5. **Add a unit test** verifying `generateArchetypeSpec(newId)` passes `validateDesignSpec(spec, getLibraryKeySet())`.
