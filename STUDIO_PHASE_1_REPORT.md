# STUDIO_PHASE_1_REPORT.md — Foundations and Spec

## Shipped
- **Config (`src/lib/studio/config.ts`)**: Env-driven `PLANNER_MODEL`, `BUILDER_MODEL`, `REVIEWER_MODEL`, `STUDIO_REVIEWER_ENABLED`, timeouts, tolerances, loop/triangle/draw-call/token caps. Never hardcodes secrets.
- **DesignSpec schema (`src/lib/studio/spec-schema.ts`)**: Full Zod validation (`specVersion: 1`, `units: "mm"`, sizes `1..2000` mm, finite positions/rotations, unique part IDs, valid connection/animation references, max 60 parts, `generic` flag handling) plus `diffDesignSpecs` and `getSpecBounds`.
- **Parts Library (`src/lib/studio/parts/`)**:
  - 14 required electronics parts (`arduino_uno`, `arduino_nano`, `esp32_devkit`, `raspberry_pi_pico`, `hc_sr04`, `ir_obstacle`, `mpu6050`, `l298n`, `sg90_servo`, `n20_motor`, `wheel`, `cell_18650`, `holder_18650`, `breadboard`)
  - 6 generic hardware parts (`chassis_plate`, `standoff`, `screw`, `wire`, `battery_box`, `switch`)
  - 5 generic primitives (`box`, `cylinder`, `sphere`, `plate`, `tube`)
  - 2D deterministic silhouettes (`silhouettes.ts`) for Front, Top, Side views
  - 3D Three.js geometry factories (`factories-3d.ts`)
  - Verified catalogue SKU map (`catalog-map.ts`) pointing only to real SKUs in `data/products.seed.json`
- **Catalogue lookup (`src/lib/studio/catalogue-lookup.ts` & `catalog-resolve.ts`)**: Server-side live Firestore lookup that clears any AI-invented SKUs and returns `null` when unavailable.
- **Sample specs (`src/lib/studio/samples.ts`)**: 3 valid sample specs (obstacle-avoiding robot car, desk IMU & proximity station, dual-sensor line follower).
- **Gemini Planner AI (`src/lib/studio/planner.ts` & `gemini-utils.ts`)**: Uses `@google/genai`, reads `PLANNER_MODEL`, retries 429 with exponential backoff ("Studio is busy"), logs real `usageMetadata` tokens and latency, validates every spec before returning.
- **Storage & Limits (`src/lib/studio/storage.ts`, `limits.ts`)**: `studioProjects/{id}`, `versions/{n}`, `builds/{buildId}`, `studioUsage`, and initial rate-limit checks.
- **API routes**: `/api/studio/parts`, `/api/studio/plan`, `/api/studio/projects`, `/api/studio/projects/[id]`.
- **Security rules & indexes**: Updated `firestore.rules`, `storage.rules`, and `firestore.indexes.json`.
- **UI**: `ConceptStudioLanding` (`/workspace/studio`) with idea form, sample cards, `StudioPartsTable`, assumptions, collapsible raw JSON (hidden by default), and saved projects list.
- **Unit tests**: `tests/unit/studio-phase1.test.ts` (6/6 passed).

## Not Done / Deferred to Later Phases
- Deterministic 2D SVG drawing renderer, approve/revise flow, version history UI (Phase 2).
- Builder AI, `iyu` runtime, AST validator, sandboxed iframe, checker, reviewer, repair loop (Phase 3).
- Interactive 3D view, store links, exports, Share to Community (Phase 4).
- Credits ledger, admin dashboard `/admin/studio`, full abuse tests (Phase 5).

## Known Issues & Decisions Needed
- **Decision needed:** `wheel` is currently unmapped (`null`) because `data/products.seed.json` only includes the full 4WD chassis kit (`IYU-037`), not standalone wheels. Confirm if you want to add standalone wheels to the catalogue.
- **Stubs used:** None for unit tests (uses recorded sample specs & fixture products). Live Gemini calls require `GEMINI_API_KEY` at runtime.

## Measured Results
- `npx vitest run tests/unit/studio-phase1.test.ts`: **6 passed / 0 failed** (13 ms test time).
