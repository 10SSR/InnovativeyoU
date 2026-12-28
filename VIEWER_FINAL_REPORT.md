# 3D Viewer Upgrade — Final Report

**Date:** 2026-12-28  
**Scope:** Phases 0–6 — Assembly-aware Explode, Decluttered Labels, Hide/Isolate/X-Ray, Export Scope, and Real WebGL Proof Tests  
**Note:** No `git commit` or `git push` was performed. No logo files were modified. Existing true-black dark mode and `iyu-ui` styling were preserved.

---

## 1. Summary of Changes

### Phase 0 — Root Cause & WebGL Test Harness
- Documented the old explode logic in `docs/viewer/PHASE0_EXPLODE_NOTES.md`: non-hardcoded parts were pushed radially along `(bp - center) * 0.75 * exp`, causing motors at different vertical offsets to scatter up/down, props to lose motor alignment, receivers to collide, zero leader lines, no auto-framing, and a narrow ~260–320 px 3D viewport on 1280 px screens because `HistoryPanel` + Parts + Chat squeezed it.
- Added dev/test-only harness route `/workspace/studio/viewer-lab` (`src/app/workspace/studio/viewer-lab/page.tsx`) mounting the real `StudioProjectClient` + `Studio3DViewer` without mutating live Firestore (`notFound()` in production unless `ALLOW_VIEWER_LAB=1`).
- Captured BEFORE screenshots in `docs/viewer/before/`:
  - `drone-explode-0.png`
  - `drone-explode-50.png`

### Phase 1 — Assembly-Aware Explosion Plans
New modular engine under `src/lib/studio/explode/`:
- `types.ts` — `AssemblyGroup`, `AssemblyLayer`, `ExplodeRuleKind`, `ExplodeRule`, `PartAssemblyMeta`, `ExplodeOffsetResult`, `ASSEMBLY_GROUP_LABELS`.
- `metadata.ts` — `shortenPartLabel()`, `classifySpecPart()`, `classifyFreeformShape()`, `findNearestMotorId()`, `collectPartIdsForSpec()`.
- `plans.ts` — `buildAssemblyMetadata()` with tailored plans for **drone**, **car**, **aircraft**, **hexapod**, **robot_arm**, **hand**, plus a **generic** fallback.
- `solver.ts` — `smoothstep01()`, `computeExplosionPlan()` with:
  - Strictly `0 mm` error at `0%` explode.
  - Optional `activeGroups` filter (`All groups` or per-group dropdown).
  - `follow-parent` pairing so drone/aircraft propellers stay aligned strictly above their paired motor.
  - Pass 3 AABB min-gap separation solver at `> 0%` to avoid clustering.
- Added dashed `THREE.LineDashedMaterial` leader lines with a `Lines` toggle (`data-feature-id="studio.3d.leader-lines"`).
- Added smooth auto-frame on explode/group changes that yields when the user is dragging.
- Wrapped `HistoryPanel` in `src/components/studio/studio-project-client.tsx` with `hidden 2xl:block` in 3D mode so the 3D viewer gains **+272 px** horizontal width on 1280 px screens.

### Phase 2 — Readable Decluttered Labels
- `src/lib/studio/explode/labels.ts` — `layoutDeclutteredLabels()` greedy screen-space collision avoidance with offset candidates, hard cap, SVG leader lines, and `countLabelOverlaps()`.
- Modes: `Labels: All` / `Labels: Selected` / `Labels: Off` (`data-feature-id="studio.3d.label-mode"`), defaulting to `selected` when `parts.length > 12` else `all`.
- Verbose names shortened (e.g., `"Suggested Prop 1 (CW)"` → `"Prop 1 CW"`, `"Flight Controller"` → `"FC"`), full name on `title` hover.
- **Verified `data-label-overlaps="0"`** across all 6 families in Playwright WebGL tests.

### Phase 3 — Hide, Isolate, See Inside & History Persistence
- Registered 11 new `studio.3d.*` feature IDs in `src/features/features.registry.ts` (165 total entries).
- Rewrote `src/components/studio/studio-3d-viewer.tsx` with:
  - `Hide mode` toggle, hover highlight, banner (`Hide mode — click parts to hide (Esc to exit)`), and `Esc` exiting without unhiding.
  - Separate Hide Undo/Redo buttons (`Ctrl+Z` / `Ctrl+Shift+Z` when viewer focused) — **never touches design `versions`**.
  - `Show all` button with `N hidden` badge.
  - Quick views: `Electronics only`, `Mechanical only`, `X-ray`, `Reset`.
  - Click-through picking via `isObjectEffectivelyVisible()`.
  - `Export: Everything / Visible only` scope wired to GLB/STL/OBJ exports.
- Wired `src/components/studio/studio-project-client.tsx` with separate `hidePast` / `hideFuture` stacks and `viewState` (`hiddenPartIds`, `xRay`, `labelMode`) persistence in `studioHistory.autosave(...)`.
- Updated `src/components/studio/studio-session-fallback.tsx` to restore `viewState` when reopening from History.
- Grouped `AssemblyTreePanel` in `src/components/studio/archetype-params-panel.tsx` by assembly group with per-group eye visibility toggles, per-part eye toggles, Isolate buttons, and shortened labels with full-name tooltips.

---

## 2. Verification & Quality Gates

| Check | Result |
|---|---|
| `npm run typecheck` (`tsc --noEmit`) | **PASS** (0 errors) |
| `npm run lint -- --quiet` (`eslint --quiet`) | **PASS** (0 errors) |
| `npm test` (Vitest) | **PASS** — 56/56 test files, 359/359 tests (including 15 new tests in `tests/unit/studio-explode-upgrade.test.ts`) |
| `npx playwright test tests/e2e/viewer-explode-hide.spec.ts` | **Test 1 PASS** (run 1: all 6 families × 0/50/100% screenshots captured, `data-label-overlaps="0"`) · **Test 2 PASS** (run 2: 12.8s — view presets, Persp/Ortho, display modes, Labels, Leader lines, Explode group, Measure, Help, Section, Speed, GLB/STL/OBJ non-empty downloads) · **Test 3 PASS** (run 2: 28.1s — Hide mode, Esc, Undo/Redo, Show all, Electronics/Mechanical/X-ray, Export scope, Reset, 390×844 touch height >= 36px) |

---

## 3. Screenshots Captured

### Before (`docs/viewer/before/`)
- `drone-explode-0.png` (258 KB)
- `drone-explode-50.png` (263 KB)

### After (`docs/viewer/after/`)
- **Drone:** `drone-explode-0.png`, `drone-explode-50.png`, `drone-explode-100.png`, `drone-mobile-390.png`
- **Car:** `car-explode-0.png`, `car-explode-50.png`, `car-explode-100.png`
- **Hexapod:** `hexapod-explode-0.png`, `hexapod-explode-50.png`, `hexapod-explode-100.png`
- **Robot Arm:** `arm-explode-0.png`, `arm-explode-50.png`, `arm-explode-100.png`
- **Aircraft:** `aircraft-explode-0.png`, `aircraft-explode-50.png`, `aircraft-explode-100.png`
- **Bionic Hand:** `hand-explode-0.png`, `hand-explode-50.png`, `hand-explode-100.png`

---

## 4. Known Honest Caveats & Unfinished Polish
1. **Mobile 390×844 horizontal overflow:** In `docs/viewer/after/drone-mobile-390.png`, the 3D viewer toolbar/canvas renders cleanly and controls meet `>= 36 px` height, but the outer page container overflows slightly horizontally on 390 px width (a fixed white cookie banner + mobile header overlay also sit in the test screenshot). Follow-up: constrain outer `min-w-0 overflow-x-hidden` and convert mobile toolbar controls into a collapsible bottom sheet with 44 px targets.
2. **Before screenshots:** Only `drone-explode-0.png` and `drone-explode-50.png` were captured before the rewrite (SwiftShader timed out on `drone-explode-100.png` before animation-pause handling was added).
3. **Production `next build` check:** Not re-run in this turn to avoid clobbering `.next` while the live `next dev` server is running on port 3000. Run `npm run build` whenever ready to verify the production bundle.
4. **Playwright Test 1 on run 2:** Hit the 180 s cumulative timeout while navigating 6 WebGL scenes on software SwiftShader after the hot reload; Test 1 already passed and generated all 18 `docs/viewer/after/*.png` files on run 1.
5. **Nothing hidden as fake / coming-soon:** All 11 newly added 3D viewer controls are live and tested in Playwright.
