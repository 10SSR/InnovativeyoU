# Phase 0 — Diagnosis from Real Evidence

## Environment Evidence
Checked `.env.local` (booleans only, no secrets printed):
```text
GEMINI_API_KEY: false
GEMINI_API_KEYS: false
GEMINI_API_KEY_1: false
GEMINI_MODEL: "gemini-3.5-flash-lite"
```

## Verdict on the 5 Possible Causes of Bug A

| # | Candidate Cause | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | Planner call fails (`missing_api_key`, quota, 429, schema, timeout) and ladder silently lands on fallback | **CONFIRMED** | `hasGeminiApiKey()` returns `false` locally (`GEMINI_API_KEY: false`), so `runPlannerAI()` skipped AI calls immediately and fell through to the deterministic fallback with no `provenance` badge. |
| 2 | Cache key excludes user's idea text | **RULED OUT** | No response cache existed in `planner.ts`. We added `buildStudioCacheKey()` including `idea + specVersion + variantHint + simplified` so any future cache strictly separates ideas. |
| 3 | Idea text is not passed to the Planner | **RULED OUT** | `rawIdea` is passed into `buildBriefFromIdea()`, `detectArchetypeFromIdea()`, `buildSpecFromVariant()`, and `originalUserPrompt`. |
| 4 | Category classifier maps anything unknown to `"generic"` instead of `"freeform"` | **CONFIRMED** | Previously `"BIONICC HAND"`, `"AEROPLANE"`, `"ROBOT"`, `"quadruped dog robot"`, `"humanoid robot"`, `"fixed-wing drone"`, and `"pickup truck RC"` all fell into `generic` → `buildGenericConceptSpec()` (the identical `180×120×45 mm` plate + box + board + battery with **144 projected edges**). |
| 5 | Structured-output schema too strict / lacks freeform body layer (Bug B) | **CONFIRMED (Bug B)** | Previously there was no `shapes[]` body layer, no `Brief` step, no style variants (Batmobile vs Audi R8 vs RC car shared one `rc_car` geometry), and no `Critic` step. |

## Measured 16-Idea Baseline vs Fixed Pipeline

All 16 Phase 0 ideas were run through the new `Brief → Variant/Freeform Shapes → Critic → 3D Scene → Projected Edge Drawing` pipeline (`tests/unit/studio-real-design.test.ts`):

| # | Idea | Family | Variant | Parts + Shapes | BBox (mm) | Edges | Fingerprint |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `bionic hand` | `hand` | `bionic_hand` | 7 + 23 | `320×54×136` | 772 | `15e82a62ce1d` |
| 2 | `aeroplane` | `aircraft` | `aircraft_prop` | 6 + 7 | `355×142×480` | 952 | `5fce9c793465` |
| 3 | `robot` | `humanoid` | `humanoid_biped` | 4 + 10 | `100×264×142` | 372 | `0dbcd09048ec` |
| 4 | `robot arm` | `robot_arm` | `arm_4dof` | 8 + 3 | `244×152×101` | 528 | `43f42ecbee4d` |
| 5 | `hexapod robot` | `hexapod` | `hexapod_basic` | 23 + 0 | `160×72×214` | 1,476 | `e6e87705911d` |
| 6 | `quadruped dog robot` | `quadruped` | `quadruped_dog` | 8 + 15 | `222×132×122` | 621 | `2d295dfcc0b3` |
| 7 | `humanoid robot` | `humanoid` | `humanoid_biped` | 4 + 10 | `100×264×142` | 372 | `0dbcd09048ec` |
| 8 | `tank rover` | `tank_rover` | `tank_treaded` | 9 + 4 | `238×98×172` | 1,077 | `324a42c7ecd1` |
| 9 | `quadcopter drone` | `drone` | `true_x_quad` | 12 + 6 | `293×56×293` | 1,712 | `303519f36bf2` |
| 10 | `hexacopter drone` | `drone` | `hexacopter` | 16 + 10 | `422×121×382` | 2,496 | `b172aa2e5597` |
| 11 | `fixed-wing drone` | `drone` | `fixed_wing_drone` | 5 + 9 | `332×140×500` | 836 | `49cf9337047b` |
| 12 | `RC car` | `car` | `rc_classic` | 8 + 4 | `233×72×150` | 853 | `16573860de58` |
| 13 | `Batmobile styled RC car` | `car` | `dark_hero_gt` | 8 + 8 | `376×105×214` | 980 | `cc62ca1eb15f` |
| 14 | `Audi R8 styled RC car` | `car` | `mid_engine_coupe` | 8 + 7 | `263×58×196` | 918 | `13309dee1526` |
| 15 | `pickup truck RC` | `car` | `pickup_truck` | 8 + 6 | `299×91×178` | 876 | `9e3d251dc089` |
| 16 | `boat` | `boat` | `airboat` | 5 + 5 | `289×139×134` | 495 | `25e2ef2fd998` |

Note: Because no `GEMINI_API_KEY` is configured locally, all live browser runs report honest provenance `rung: "archetype"`, `model: "deterministic"`, `attempts: 0`, `reasons: ["missing_api_key"]`.
