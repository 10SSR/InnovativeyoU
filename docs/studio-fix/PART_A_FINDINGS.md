# Part A Findings — Evidence Before Fixes

**Date:** 2026-12-28  
**Environment:** Local `next dev` (`GEMINI_API_KEY` is currently empty/missing in `.env.local`, so deterministic planner/enhance paths executed locally).  
**Evidence directory:** `docs/studio-fix/before/`

---

## 1. Which family & variant did `"tank"` resolve to, and why?

- **Does a dedicated `tank` family exist?** **NO.**
- **Proof:**
  - `src/lib/studio/brief.ts` — `KNOWN_FAMILIES` (lines 3–20) contains `"tank_rover"`, NOT `"tank"`.
  - `src/lib/studio/brief.ts` — `FAMILY_SYNONYM_RULES` (line 64) maps `/\b(tank|rover|ugv|4wd|tracked|obstacle|...)\b/i` to `"tank_rover"`.
  - `src/lib/studio/variants/mechanical-variants.ts` — `buildTankRover(brief)` (lines 536–592) checks `isTank = /tank/i.test(...)` and produces `family: "tank_rover"`, `variant: "tank_treaded"` with:
    - 1 wedge hull, 2 box track pods, 1 cylinder turret dome, 1 cylinder cannon tube, **plus 4 regular `wheel` parts** (`wheel_f_l`, `wheel_f_r`, `wheel_r_l`, `wheel_r_r`) — no sloped glacis, no turret ring, no muzzle brake, no drive sprockets, no idler wheels, no road wheels, no hatches, no fenders, no antenna.
  - Worse, in `src/lib/studio/spec-editor.ts` (`getEnhanceCandidates(family)`, lines 67–115), `"tank_rover"` has **no branch** and falls directly through to the `// car / tank_rover / default` branch (lines 102–114), which gives it **car parts**!

---

## 2. Where does the extras library live, is it scoped, and what does the Enhance prompt contain?

- **Extras library:** `src/lib/studio/variants/extras.ts` — `buildExtraShapes(kind, opts)` (lines 7–181).
- **Is it scoped by family?** **NO.**
  - `src/lib/studio/variants/types.ts` — `ExtraKind` (lines 4–14) is just a flat union (`"fin" | "scoop" | "vent" | "spoiler" | "canopy" | "skirt" | "light_bar" | "antenna" | "guard" | "bumper"`).
  - There is NO `allowedFamilies`, NO `allowedVariants`, NO `mountsOn`, and NO `maxCount`.
- **Deterministic Enhance path (`src/lib/studio/spec-editor.ts`):**
  - `enhanceDesignSpec(spec)` (lines 139–213) calls `getEnhanceCandidates(family)` (line 67). Because `tank_rover` falls through to the car list, it adds:
    - `vent` (`Side Cooling Vent`), `spoiler` (`Rear Wing Blade` + `Wing Pylon`), `scoop` (`Roof Air Scoop`), `light_bar` (`LED Light Bar`), `skirt` (`Side Aero Skirt`), `bumper` (`Front Bumper Bar`), `antenna` (`Telemetry Antenna`), `fin` (`Vertical Tail Fin`).
  - **Root cause of stacking extras on extras:** `getAssemblyMetrics(spec)` (lines 41–65) recomputes `topY = max(s.position[1] + s.size[1]/2)` over **all** existing shapes including previously added extras. On Enhance #2, the new `scoop`/`fin`/`canopy` mounts at `topY + 10/26` on top of the spoiler/antenna added by Enhance #1!
- **Live reproduction output (`docs/studio-fix/before/enhance-repro.json`):**
  - `"tank"` (`tank_rover / tank_treaded`):
    - Enhance #1: `Side Cooling Vent [aero] @ y=75`, `Rear Wing Blade [aero] @ y=158`, `Wing Pylon [aero] @ y=146`.
    - Enhance #2: `Roof Air Scoop [aero] @ y=170` (stacked ABOVE the spoiler!), `LED Light Bar [lights] @ y=67`.
  - `"battle tank"` & `"RC tank"`: Identical car-part nonsense (`Rear Wing Blade @ y=158`, then `Roof Air Scoop @ y=170`).
  - `"drone"` (`drone / true_x_quad`):
    - Enhance #1: `Protective Guard Ring @ y=77`, `Telemetry Antenna @ y=103`.
    - Enhance #2: `LED Light Bar @ y=53`, `Cockpit Canopy @ y=136` (stacked ABOVE the telemetry antenna!).
  - `"RC car"` (`car / rc_classic`):
    - Enhance #1: `Side Cooling Vent @ y=39`, `Roof Air Scoop @ y=80`.
    - Enhance #2: `LED Light Bar @ y=37`, `Side Aero Skirt @ y=14`.
- **Critic path (`src/lib/studio/critic.ts`):**
  - `applyCriticPatches()` (lines 160–189) calls `buildExtraShapes(op.extra, ...)` with **zero** `allowedFamilies` check and **zero** duplicate / `mountsOn` guard.
- **AI Enhance prompt (`src/lib/studio/planner.ts` & `src/app/api/studio/projects/[id]/revise/route.ts`):**
  - `planner.ts` lines 500–501: sends `ORIGINAL IDEA` + `CURRENT STARTER SPEC` JSON. It does **NOT** send the `DesignBrief` (`family`, `style_keywords`, `must_have_features`), does **NOT** send a family-filtered extras list, and has **NO** post-AI validator rejecting car-only extras on non-cars.
  - Note: in `revise/route.ts` lines 88–93, `idea` is replaced by `baseVersionDoc.spec.summary` instead of preserving the user's original prompt idea.

---

## 3. Header button handlers & navigation duplication

| Control | File & Line | Exact Handler | Duplication / Issue |
|---|---|---|---|
| `Approve & view 3D` (`studio-approve-btn`) | `src/components/studio/studio-project-client.tsx:1023` | `handleApproveAndBuild()` → sets `approvedVersion` + calls `switchViewMode("3d")` | Duplicates the `3D` view tab; user expects one way to open 3D. |
| `Rebuild 3D` (`studio-rebuild-direct-btn`) | `src/components/studio/studio-project-client.tsx:992` | `setRebuildNonce(n => n + 1)` + `switchViewMode("3d")` | Duplicates the `3D` view tab; 3D should automatically stay in sync with `spec`. |
| `Back to 2D` (`studio-3d-back-2d`) | `src/components/studio/studio-3d-viewer.tsx:966` | `onBackToDrawing()` → `switchViewMode("drawing")` | Exact duplicate of the `2D Drawing Sheet` / `drawing` tab. |
| Desktop mode switch (`studio-mode-drawing`, `studio-mode-3d`) | `src/components/studio/studio-project-client.tsx:1204,1216` | `switchViewMode("drawing" \| "3d")` | Separate control set from mobile tabs (`studio-mobile-tabs`) — two overlapping view-switching UIs (desktop switch vs mobile tab strip). |
| Mobile tabs (`studio-mobile-tab-drawing/parts/chat/3d`) | `src/components/studio/studio-project-client.tsx:1234` | `switchViewMode` (for `drawing`/`3d`) or `setMobileTab` (for `parts`/`chat`) | Clean mobile tab bar. |
| Left panel tabs (`studio-left-tab-parts/tree/params`) | `src/components/studio/studio-project-client.tsx:1270` | `setLeftTab("parts" \| "tree" \| "params")` | Distinct side-panel tabs (no overlap with `drawing`/`3d`). |
| Provenance badge (`studio-provenance-badge`) | `src/components/studio/studio-project-client.tsx:915` | Shown when `process.env.NODE_ENV !== "production"` | Should explicitly check `process.env.NODE_ENV !== "production" \|\| isAdmin` and be confirmed hidden for normal signed-in / guest users in production mode. |

---

## 4. How current explode code computes positions, and why screenshots look bad

- **Files:** `src/lib/studio/explode/plans.ts` (`buildAssemblyMetadata`, lines 187–237) and `src/lib/studio/explode/solver.ts` (`computeExplosionPlan`, lines 23–200).
- **Bugs confirmed by visually inspecting `docs/studio-fix/before/*.png`:**
  1. **Floor rule violation (parts drop below `y = 0` ground grid):**
     - `drone-explode-100.png`: `4S Battery` drops below the ground grid.
     - `hand-explode-100.png`: **ALL servos (`Tendon Servo 1/2/3`), `18650 Battery Pack`, and `Arduino Nano`** drop straight THROUGH the floor grid (`y < 0`) with dashed leader lines piercing the grid!
     - `hexapod-explode-100.png`: Battery drops below the floor grid.
     - `arm-explode-100.png`: `6V Servo Pack` drops below the floor grid.
     - `aircraft-explode-100.png`: `LiPo Flight Battery` and landing gear drop below the floor grid.
  2. **Hardcoded gap sizes instead of assembly-scaled gaps:** `plans.ts` uses fixed literals (`gap: 48`, `92`, `112`) regardless of assembly bounding-box size.
  3. **No `tank` explosion plan:** `detectFamily()` in `plans.ts` has no `"tank"` or `"tank_rover"` branch, so tanks fall into `generic` alternating X/Y scatter!
  4. **Poor axis separation on several families:**
     - `aircraft-explode-100.png`: `main_wing` is a single shape at `z = 0`, so `lateral` picks `+1` and slides the entire wing sideways to one side instead of lifting symmetrically!
     - `car-explode-100.png`: `spoiler` detaches higher than the body shell; `ESP32` and `Rear-Left Wheel` labels cross awkwardly over the greenhouse.
     - `arm-explode-100.png`: `Upper Forearm Beam` and `Gripper` drift apart horizontally without coherent joint axes.
     - `hexapod-explode-100.png`: servos and leg links all get pushed with the same `gap: 44`, scattering coxa/femur/tibia awkwardly.
  5. **No coherent `minY >= 0` lift pass:** `solver.ts` never checks if any exploded bounding box dips below `y = 0` to lift the whole exploded assembly cleanly above the ground grid.

---

## 5. Before Screenshots Saved (`docs/studio-fix/before/`)
- `tank-draft-before.png` (confirms `tank` → `tank_treaded` archetype fallback)
- `enhance-repro.json` (full Parts & shapes before/after for `tank`, `battle tank`, `RC tank`, `drone`, `RC car`)
- `drone-explode-{0,50,100}.png`, `car-explode-{0,50,100}.png`, `hexapod-explode-{0,50,100}.png`, `arm-explode-{0,50,100}.png`, `aircraft-explode-{0,50,100}.png`, `hand-explode-{0,50,100}.png`
