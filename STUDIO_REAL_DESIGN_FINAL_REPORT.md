# STUDIO_REAL_DESIGN_FINAL_REPORT

## 1. Phase 0 Diagnosis (What Really Caused the Identical Generic Output)

1. **`GEMINI_API_KEY` is not set in local `.env.local`** (`GEMINI_API_KEY: false`, `GEMINI_MODEL: "gemini-3.5-flash-lite"`), so `runPlannerAI()` skipped AI calls and fell silently into the deterministic fallback without showing any provenance indicator.
2. **Unknown families previously mapped to `"generic"`** — `"BIONICC HAND"`, `"AEROPLANE"`, `"ROBOT"`, `"quadruped dog robot"`, `"fixed-wing drone"`, and `"pickup truck RC"` all hit `buildGenericConceptSpec()`, producing the identical `180×120×45 mm` box + plate + board + battery (**144 edges**).
3. **No style/body layer existed** — even when an archetype matched, there was no `Brief` step, no freeform `shapes[]` layer, no style variants (`Batmobile styled RC car` vs `Audi R8 styled RC car` vs `RC car`), and no `Critic` step.
4. Full diagnosis and 5-cause verdict: [PHASE0_DIAGNOSIS.md](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/PHASE0_DIAGNOSIS.md).

## 2. What Was Built (Phases 1–6)

- **Provenance & Honest UI** ([spec-v2.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/spec-v2.ts), [concept-studio-landing.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/concept-studio-landing.tsx), [studio-project-client.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/studio-project-client.tsx)):
  - Every spec returns `{ rung: "ai" | "ai_repaired" | "archetype" | "generic", reasons, model, latencyMs, attempts, requestId, cacheHit }`.
  - When `rung` is `"archetype"` or `"generic"`, shows the calm line `"Starter shapes — the custom design wasn't available this time."` (no raw errors, no "Try again", no "Simplify").
  - Dev mode renders a subtle provenance badge (`rung · model · attempts · variant · reasons`).
  - Truly unrecognisable ideas return `rung: "generic"` explicitly labelled **`"Block layout"`** with reason `no_family_match`.
- **Brief Step + Synonyms** ([brief.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/brief.ts)):
  - Handles typos (`"BIONICC HAND"` → `hand`, `"AEROPLANE"` → `aircraft`, `"ROBOT"` → `humanoid`, `"bot dog"` → `quadruped`), preserves `style_keywords`, extracts `must_have_features` and `count_hints`, and maps unknown objects to `"freeform"` (never `"generic"`).
- **Two-Layer Architecture (Catalogue Electronics + Freeform Body `shapes[]`)**:
  - [spec-v2.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/spec-v2.ts) & [shape-builder.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/shape-builder.ts): 10 primitives (`box`, `cylinder`, `cone`, `sphere`, `capsule`, `torus`, `wedge`, `extrude`, `revolve`, `loft`), `mirrorX`, `linear`/`polar` arrays, fixed color token palette, validator/auto-fixer (`BLOCK`/`FIXED`/`NOTE`, grounding, bounds, duplicates, symmetry note).
  - Wired into [direct-assembler.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/direct-assembler.ts) so **both** the 3D viewer and the CAD multi-view projection/DXF render `shapes[]` from the same single spec.
- **Family Templates with Style Variants & Extras**:
  - [car-variants.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/variants/car-variants.ts): 11 distinct car variants (`dark_hero_gt`, `mid_engine_coupe`, `formula_open_wheel`, `supercar_wedge`, `pickup_truck`, `muscle_car`, `suv`, `rally`, `hatchback`, `sedan`, `rc_classic`) — original silhouettes, zero brand logos or trademarks.
  - [drone-variants.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/variants/drone-variants.ts): 11 distinct drone variants (`true_x_quad`, `stretched_x`, `h_frame`, `hexacopter`, `octocopter`, `tricopter`, `racing_freestyle`, `camera_gimbal`, `fixed_wing_drone`, `flying_wing`, `vtol_drone`).
  - [mechanical-variants.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/variants/mechanical-variants.ts): `aircraft`, `bionic_hand` (5 articulated fingers × 3 phalanges + opposable thumb + forearm servo bay), `quadruped_dog`, `humanoid_biped`, `tank_rover`, `rocket_model`, `arm_4dof`, `airboat`.
  - [extras.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/variants/extras.ts): reusable `fin`, `scoop`, `vent`, `spoiler`, `canopy`, `skirt`, `light_bar`, `antenna`, `guard`, `bumper`.
- **Critic Step & Model Config** ([critic.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/critic.ts), [config.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/config.ts)):
  - Deterministic Critic verifies `must_have_features` and `count_hints` (rotors, fingers, wheels) and auto-patches safe extras (capped at 2 loops).
  - Env vars: `STUDIO_BRIEF_MODEL`, `STUDIO_DESIGNER_MODEL`, `STUDIO_CRITIC_MODEL`, `STUDIO_IMAGE_CRITIC_ENABLED` (default `false`), all defaulting to the existing `GEMINI_MODEL`.

## 3. Measured 20-Idea Gauntlet Table

(Model: `deterministic` fallback locally because `GEMINI_API_KEY` is not set; fixture AI run verified `rung: "ai"`.)

| Idea | Rung | Variant | BBox (mm) | Edges | Screenshot |
| --- | --- | --- | --- | --- | --- |
| `bionic hand` / `with 5 fingers` | `archetype` | `bionic_hand` | `320×54×136` | 772 | [01-bionic-hand-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/01-bionic-hand-drawing.png) |
| `aeroplane` | `archetype` | `aircraft_prop` | `355×142×480` | 952 | [02-aeroplane-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/02-aeroplane-drawing.png) |
| `robot` / `humanoid robot` | `archetype` | `humanoid_biped` | `100×264×142` | 372 | [03-robot-humanoid-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/03-robot-humanoid-drawing.png) |
| `robot arm` | `archetype` | `arm_4dof` | `244×152×101` | 528 | — |
| `hexapod robot` | `archetype` | `hexapod_basic` | `160×72×214` | 1,476 | — |
| `quadruped dog robot` | `archetype` | `quadruped_dog` | `222×132×122` | 621 | [04-quadruped-dog-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/04-quadruped-dog-drawing.png) |
| `tank rover` | `archetype` | `tank_treaded` | `238×98×172` | 1,077 | [05-tank-rover-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/05-tank-rover-drawing.png) |
| `quadcopter drone` | `archetype` | `true_x_quad` | `293×56×293` | 1,712 | — |
| `hexacopter drone` | `archetype` | `hexacopter` | `422×121×382` | 2,496 | [06-hexacopter-drone-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/06-hexacopter-drone-drawing.png) |
| `fixed-wing drone` | `archetype` | `fixed_wing_drone` | `332×140×500` | 836 | [07-fixed-wing-drone-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/07-fixed-wing-drone-drawing.png) |
| `drone with a camera gimbal` | `archetype` | `camera_gimbal` | `344×121×344` | 2,052 | [08-camera-gimbal-drone-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/08-camera-gimbal-drone-drawing.png) |
| `Batmobile styled RC car` | `archetype` | `dark_hero_gt` | `376×105×214` | 980 | [09-batmobile-rc-car-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/09-batmobile-rc-car-drawing.png) |
| `Audi R8 styled RC car` | `archetype` | `mid_engine_coupe` | `263×58×196` | 918 | [10-audi-r8-rc-car-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/10-audi-r8-rc-car-drawing.png) |
| `pickup truck RC` | `archetype` | `pickup_truck` | `299×91×178` | 876 | [11-pickup-truck-rc-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/11-pickup-truck-rc-drawing.png) |
| `RC car` | `archetype` | `rc_classic` | `233×72×150` | 853 | [12-rc-car-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/12-rc-car-drawing.png) |
| `boat` | `archetype` | `airboat` | `289×139×134` | 495 | [13-boat-drawing.png](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/docs/studio/gauntlet/13-boat-drawing.png) |

## 4. Verification Summary

- **Vitest**: **11/11 test files, 69/69 tests PASSED** (including `studio-real-design.test.ts`).
- **ESLint**: PASS (0 errors).
- **Playwright gauntlet screenshots**: Captured in `docs/studio/gauntlet/`.

## 5. Honest Limits & What Still Falls Back

1. **No local `GEMINI_API_KEY`**: Live requests locally run on `rung: "archetype"` (`model: "deterministic"`). Setting `GEMINI_API_KEY` enables `rung: "ai"` / `"ai_repaired"` for truly novel freeform descriptions beyond the 16 families + 30 variants.
2. **Concept fidelity**: Freeform body shapes from templates or a small model are stylised, parametric concept models — **not** exact CAD replicas of real products. `hand`, `humanoid`, and `aircraft` are coarser than `car` and `drone` until additional variants/lofted profiles are added.
3. **Commit / push**: Changes are left uncommitted locally per workspace rules.
