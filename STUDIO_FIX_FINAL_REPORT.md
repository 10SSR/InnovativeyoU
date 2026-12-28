# Studio Fix Final Report (Parts A–E)

**Date:** 2026-12-28  
**Scope:** Part A (Evidence) · Part B (Header & Nav Cleanup) · Part C (Tank Family & Family-Scoped Enhance with AI) · Part D (Exploded View Rebuild & Visual Review) · Part E (This Report)  
**Environment Note:** `.env.local` has no `GEMINI_API_KEY` configured (`EMPTY_OR_MISSING`), so Enhance reproduction and proofs exercised the deterministic family-aware engine locally; the AI Enhance prompt & post-AI car-extra blocker are also wired and unit-tested. No `git commit` or `git push` was performed (waiting for explicit confirmation). No logo files were modified.

---

## 1. What Was Removed, Merged, or Kept (For Veto)

| Item | Action | Reason / Details |
|---|---|---|
| `Approve & view 3D` header button (`studio-approve-btn`, `studio.header.approve`) | **Removed** | Duplicated the `3D` tab. Stored `approvedVersion` data is preserved so existing approved projects still show a small read-only `Approved` badge. |
| `Rebuild 3D` header button (`studio-rebuild-direct-btn`, `studio.header.rebuild-3d`) | **Removed** | Duplicated the `3D` tab. `Studio3DViewer` automatically rebuilds whenever `spec`, `theme`, or hidden parts change. |
| `Back to 2D` banner button (`studio-3d-back-2d`) | **Removed** | Duplicated the `Drawing` tab. Status banner text (`Ready — N meshes · ...`) is kept. |
| Duplicate desktop/mobile tab bars (`studio-mode-drawing/3d` + `studio-mobile-tabs`) | **Merged into ONE strip** | Single canonical `studio-view-tabs` strip: `Drawing` \| `3D` on desktop; `Drawing` \| `Parts` \| `Chat` \| `3D` on mobile. Zero duplicate drawing/3D buttons in the DOM. |
| Provenance badge (`studio-provenance-badge`) | **Gated to Admin & Dev only** | Updated `StudioProjectClient` to show provenance only when `process.env.NODE_ENV !== "production" \|\| isAdmin` (server passes `isAdmin={profile?.role === "admin"}` from `src/app/workspace/studio/[id]/page.tsx`). |
| `Enhance with AI` button (`studio-enhance-btn`, `studio.header.enhance-ai`) | **Kept & Upgraded** | Opens a family-aware dialog (`"What should be improved? (optional)"`) with 4 family-specific suggestion chips and plain `"Added: ..."` summary output. |

---

## 2. Final Studio Navigation Map

| Area | Controls | Unique Job |
|---|---|---|
| **Project Header** | Back (`studio-back-list`), Title + Rename (`studio-rename-btn`), Undo (`studio-version-undo`), Redo (`studio-version-redo`), Versions (`studio-version-history-toggle`), Share (`studio-share-community`), Delete (`studio-delete-btn`), **Enhance with AI** (`studio-enhance-btn`) | Project management, spec history, sharing, deletion, and family-aware enhancement. |
| **Canonical View Tabs** (`studio-view-tabs`) | `Drawing` (`studio-mode-drawing`), `3D` (`studio-mode-3d`), plus mobile-only `Parts` / `Chat` | One unique switch between 2D CAD Drawing and interactive 3D View (URL-synced `?view=2d\|3d`). |
| **Left Inspector Tabs** | `Parts` (`studio-left-tab-parts`), `Tree` (`studio-left-tab-tree`), `Params` (`studio-left-tab-params`) | Side-panel inspector views (BOM table, grouped assembly tree with eye/isolate toggles, archetype parameters). |
| **3D Viewer Toolbar** | Presets (`Front`–`Iso`), Fit, `Persp/Ortho`, Display mode, `Labels`, `Measure`, `Play/Pause`, `Thumb`, `Export scope` + `GLB/STL/OBJ`, `Help`, `Hide mode`, Hide `Undo/Redo`, `Show all`, `Electronics only`, `Mechanical only`, `X-ray`, `Explode` slider + group selector + `Lines` toggle, `Section`, `Speed`, `Reset` | 3D inspection, visibility control, explosion, and export. |

Verified on `/workspace/studio/viewer-lab?family=tank&view=3d`: `approve:0, rebuild:0, back2d:0`.

---

## 3. New Real `tank` Family & Variants

Added `"tank"` to `KNOWN_FAMILIES` in `src/lib/studio/brief.ts` (matching `tank`, `battle tank`, `main battle tank`, `mbt`, `panzer`, `army tank`, `RC tank`, `tank destroyer`, `recon tank` **before** `tank_rover` and `car`).

New module: `src/lib/studio/variants/tank-variants.ts` with 4 variants:
1. **`tank_mbt`** — Modern Battle Tank (sloped composite glacis hull, angular turret on bearing ring, long smoothbore barrel + fume extractor + muzzle brake, left/right track pods with sprocket + idler + 5 road wheels per side, hatches, antenna, fenders).
2. **`tank_ww2`** — WWII-Style Tank (stepped hull, rounded cast turret, muzzle brake, 10 road wheels).
3. **`tank_light_recon`** — Light Recon Tank (compact sloped hull, low profile turret, shorter barrel, 8 road wheels).
4. **`tank_destroyer`** — Turretless Tank Destroyer (low sloped casemate superstructure, long fixed gun barrel, muzzle brake, 10 road wheels).

Catalogue electronics: 2× `n20_motor` (differential drive), `l298n` dual motor driver, `holder_18650` battery pack, `esp32_devkit` controller, and optional `sg90_servo` turret traverse servo. Zero car wheels!

---

## 4. Extras Scoping Table (`src/lib/studio/variants/extras.ts`)

| Extra | Allowed Families | Mounts On | Max |
|---|---|---|---|
| `spoiler`, `skirt`, `scoop` | **`car` ONLY** | `body`, `cabin` | 1 |
| `bumper` | `car`, `tank_rover` | `body`, `chassis` | 1 |
| `fin` | `car`, `aircraft`, `rocket` | `body`, `fuselage`, `tail`, `airframe` | 1 |
| `reactive_armor`, `tank_side_skirts`, `smoke_launchers`, `commander_cupola`, `spare_tracks` | **`tank` ONLY** | `hull`, `turret`, `drive` | 1 |
| `tow_hooks` | `tank`, `tank_rover` | `hull`, `chassis` | 1 |
| `searchlight` | `tank`, `tank_rover`, `boat` | `turret`, `hull`, `cabin` | 1 |
| `prop_guards`, `landing_skids` | `drone` | `frame` | 1 |
| `camera_mount` | `drone`, `aircraft`, `tank_rover`, `hexapod` | `frame`, `fuselage`, `hull`, `chassis` | 1 |
| `underwing_pods`, `pitot_probe` | `aircraft` | `wing`, `fuselage` | 1 |
| `deck_rails`, `buoyancy_fenders` | `boat` | `hull`, `cabin` | 1 |
| `cable_clips` | `robot_arm`, `hand`, `hexapod`, `quadruped`, `humanoid` | `arm`, `leg`, `forearm`, `palm`, `body` | 1 |
| `wrist_pad` | `hand` | `forearm`, `wrist` | 1 |
| `grip_pads` | `hand`, `robot_arm` | `palm`, `arm` | 1 |
| `sensor_mast` | `hexapod`, `quadruped`, `tank_rover`, `boat` | `body`, `hull`, `chassis` | 1 |
| `vent`, `canopy`, `light_bar`, `antenna`, `guard` | Explicit non-car-aero subsets (no spoiler/skirt/scoop) | Base structural group | 1 |
| `structural_brace` | `all` (**only** extra returned for unknown/freeform families) | Base structure | 1 |

**Key Enhance Bug Fixes:**
- `getAssemblyMetrics(spec, true)` ignores prior extras (`enh_*`, `critic_*`, `ai_ex_*`), stopping extras from stacking on top of previous extras (no more scoop at `y=170` on top of spoiler at `y=158`).
- `runDeterministicCritic` and `applyCriticPatches` now enforce `isExtraAllowedForFamily()`.
- `planner.ts` now passes the full `DesignBrief`, optional `enhanceFocus`, and family-filtered allowed extras into the AI Enhance prompt, plus a post-AI blocker stripping disallowed car extras on non-cars.

---

## 5. Verification & Proof Artifacts

- **`npm run typecheck`** (`tsc --noEmit`): **PASS** (0 errors)
- **`npm run lint -- --quiet`** (`eslint --quiet`): **PASS** (0 errors)
- **`npm test`** (Vitest): **PASS** — **57/57 files, 378/378 tests** (including 16 new tests in `tests/unit/studio-enhance-scoping.test.ts` and updated floor-rule + tank explode tests in `tests/unit/studio-explode-upgrade.test.ts`).
- **Part A Evidence:** [docs/studio-fix/PART_A_FINDINGS.md](docs/studio-fix/PART_A_FINDINGS.md), `docs/studio-fix/before/enhance-repro.json`, `docs/studio-fix/before/tank-draft-before.png`, and `docs/studio-fix/before/*.png`.
- **Enhance Before/After:** `docs/studio-fix/enhance/tank-before-enhance.png`, `tank-enhance-dialog.png`, `tank-after-enhance-3d.png`, `car-after-enhance-3d.png`.
- **Explode After & Review:** [docs/studio-fix/EXPLODE_REVIEW.md](docs/studio-fix/EXPLODE_REVIEW.md) + `docs/studio-fix/after/{drone,car,tank,hexapod,arm,aircraft,hand}-explode-{0,50,100}.png`.

## 6. Minor Items Remaining / Notes
1. **Tank label truncation:** In `tank-explode-0.png` and `tank-explode-100.png`, `"Dual Track Driver…"` truncates at 18 chars (all other labels shorten cleanly: `Motor L`, `Motor R`, `Hull Plate`, `Battery`, `ESP32`, `Turret Servo`).
2. **Next.js dev overlay badge (`1 Issue`):** Appears in bottom-left during local dev screenshots — should be checked in Part F console-error sweep.
3. **`GEMINI_API_KEY` absent locally:** Live Gemini Enhance runs require a configured key; deterministic fallback + post-AI validator + prompt wiring were verified.
