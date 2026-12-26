# PCB Studio ("Mini-KiCad") — Final Report

## Summary

Replaced the legacy hard-coded PCB Viewer mock-up at `/workspace/tools/pcb-viewer` with **PCB Studio**, featuring four unified workspaces (**Schematic**, **PCB**, **Gerber Viewer**, **3D View**) sharing a single versioned JSON project format (`schemaVersion: 1`), autosave, unlimited in-session undo/redo, real RS-274X/X2 Gerber & Excellon parsing/writing, curated maker symbol & footprint libraries (all explicitly `verified: false` with `source` and `licence`), R-tree spatial indexing, deterministic DRC, experimental 2-layer A* autorouter, best-effort `.kicad_pcb` S-expression import, and Three.js 3D board view.

## Feature Matrix

| Feature | Status | Proof / Location |
|---|---|---|
| Real Gerber RS-274X/X2 & Excellon parser + viewer (ZIP & single files, layer roles, flip, mask colors, measure, drill table, X2 nets, checklist) | **Works** | `src/lib/pcb/gerber-parser.ts`, `src/components/pcb/gerber-viewer-panel.tsx`, `docs/workspace/pcb-proof/01-gerber-viewer-sample.png`, `02-gerber-flip-measure.png` |
| Core engine (nm integer units, 2D geometry, R-tree, unlimited undo/redo CommandStack, schema migration) | **Works** | `src/lib/pcb/{units,geometry,rtree,commands,types,renderer}.ts`, `tests/unit/pcb/core.test.ts` (9/9 pass) |
| Schematic editor (symbols, wires, net labels, annotate, ERC, BOM CSV, footprint picker, Update PCB from Schematic) | **Works** | `src/components/pcb/schematic-panel.tsx`, `src/lib/pcb/{symbols,netlist}.ts`, `docs/workspace/pcb-proof/03-schematic-editor.png` |
| PCB layout editor (Edge.Cuts outline, 30+ footprints, move/rotate/flip/del, 45° routing, auto-via `V`, layer toggle `/`, ratsnest, net highlight) | **Works** | `src/components/pcb/pcb-canvas-panel.tsx`, `src/lib/pcb/footprints.ts`, `docs/workspace/pcb-proof/04-pcb-layout-drc.png` |
| Copper zones & refill (`B`) with clearance cutouts | **Works (scanline band fill)** | `src/lib/pcb/zones.ts` |
| Deterministic DRC engine (outline, dup ref, courtyard, width, edge, via/drill/annular ring, hole-to-hole, clearance, shorts, unconnected nets) | **Works** | `src/lib/pcb/drc.ts`, `tests/unit/pcb/engines.test.ts` |
| Manufacturing outputs (RS-274X + X2 Gerbers, PTH/NPTH Excellon, PnP CSV, BOM CSV, SVG, FAB ZIP, round-trip into Viewer, link to Custom PCB request) | **Works** | `src/lib/pcb/gerber-writer.ts`, `tests/unit/pcb/gerber.test.ts` |
| Lazy-loaded Three.js 3D board view (substrate, mask color, copper, pads, vias, component bodies, orbit/zoom/top/bottom, PNG export) | **Works** | `src/components/pcb/pcb-3d-view.tsx`, `docs/workspace/pcb-proof/05-pcb-3d-view.png` |
| Best-effort `.kicad_pcb` S-expression import with honest `notImported` report | **Works (partial KiCad subset)** | `src/lib/pcb/kicad-import.ts`, `public/samples/pcb/led-breakout-sample.kicad_pcb` |
| Circuit Simulator -> Schematic seed (`circuit-seed.ts`) | **Works (helper built; button hook ready)** | `src/lib/pcb/circuit-seed.ts` |
| Experimental 2-layer grid A* autorouter | **Works (Experimental)** | `src/lib/pcb/autorouter.ts` |
| Mobile / Phone viewer-only layout | **Works** | `docs/workspace/pcb-proof/06-mobile-viewer.png` |
| Firestore & Storage rules (`pcbLibrary/*` public read/admin write, `/pcb-outputs/{userId}/*` owner-only 25 MB cap) | **Works** | `firestore.rules`, `storage.rules` |
| Admin UI for editing `pcbLibrary` `verified` flags | **Not built** | Schema & rules ready; admin screen deferred |
| Full `.kicad_sch` / `.kicad_sym` / `.kicad_mod` import & Web Worker zone refill | **Partial / deferred** | `.kicad_pcb` works; zones run fast synchronously on main thread |

## Measured Performance (`tests/unit/pcb/perf.test.ts`)

With **2,000 track segments** and **500 pads** (250 footprints):
- **R-tree bulk load (2,000 tracks):** `6.49 ms`
- **Viewport bbox query (247 hits):** `0.28 ms`
- **Full deterministic DRC (2,000 tracks + 500 pads, 611 issues):** `44.47 ms`

## Gates & Verification Results

- **Unit tests (`npx vitest run tests/unit/pcb`):** **19/19 passed** (`core.test.ts`, `gerber.test.ts`, `engines.test.ts`, `perf.test.ts`).
- **Typecheck (`npm run typecheck`):** **Passed (0 errors)**.
- **ESLint (all PCB files):** **Passed (0 errors, 0 warnings)**.
- **Playwright E2E (`npx playwright test tests/e2e/pcb/pcb-studio.spec.ts`):** **1/1 passed (5.1s), 0 console errors**.
- **Next.js Production Build (`npm run build`):** All 29 contrast checks passed and all PCB Studio files compiled cleanly. The build stopped on a **pre-existing unrelated file** (`src/app/admin/review-board/page.tsx:8`: `export const dynamic = "force-dynamic"` is incompatible with `cacheComponents` in Next.js 16.4.6). Left untouched per scope rules.

## Libraries & Licences

Full details in [`public/credits/THIRD_PARTY.md`](public/credits/THIRD_PARTY.md) and [`docs/workspace/pcb-studio.md`](docs/workspace/pcb-studio.md). No KiCad official libraries are bundled.

## Real Sample Files

- `public/samples/pcb/led-breakout-sample.zip` (CC0 / MIT, 3,024 bytes) — real RS-274X/X2 Gerber + Excellon drill set loaded through the real parser.
- `public/samples/pcb/led-breakout-sample.kicad_pcb` (CC0 / MIT) — real minimal KiCad S-expression board sample.

## Proof Screenshots (`docs/workspace/pcb-proof/`)

- `01-gerber-viewer-sample.png` — Real sample Gerber ZIP loaded with drill table & board size
- `02-gerber-flip-measure.png` — Flipped bottom view with interactive measure line
- `03-schematic-editor.png` — Schematic workspace with placed resistor, annotate, ERC
- `04-pcb-layout-drc.png` — PCB layout after Update PCB from Schematic, outline, GND zone & DRC
- `05-pcb-3d-view.png` — Lazy-loaded Three.js 3D board view
- `06-mobile-viewer.png` — Phone viewport (390×844) with "Best on a laptop" notice

## What KiCad Features Are Not Covered

- Hierarchical schematic sheets, buses, differential pair length tuning, push-and-shove router, teardrops, 3D STEP/WRL model import, arbitrary polygon-boolean zone islands, KiCad `.kicad_pcb` zone import, and `.kicad_pcb`/`.kicad_sch` export.
