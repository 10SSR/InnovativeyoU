# PCB Studio Architecture & Reference

## Overview

PCB Studio replaces the legacy hard-coded PCB Viewer mock-up at `/workspace/tools/pcb-viewer` with a unified, local-first KiCad-workflow tool containing four workspaces sharing a single versioned JSON project (`schemaVersion: 1`):

1. **Schematic** (`src/components/pcb/schematic-panel.tsx`)
2. **PCB Layout** (`src/components/pcb/pcb-canvas-panel.tsx`)
3. **Gerber Viewer** (`src/components/pcb/gerber-viewer-panel.tsx`)
4. **3D View** (`src/components/pcb/pcb-3d-view.tsx`, lazy-loaded via `next/dynamic`)

## Core Engine (`src/lib/pcb/`)

- `units.ts` — Exact nm integer conversions (`1 mm = 1,000,000 nm`), mil/mm formatting, grid snapping.
- `geometry.ts` — 2D shapes, point/segment distance, polygon area/winding, point-in-polygon, miter-clamped offsetting, 45° routing elbows, closed-outline loop verification.
- `rtree.ts` — Zero-dependency deterministic 2D R-tree spatial index.
- `commands.ts` — Unlimited in-session undo/redo `CommandStack<T>`.
- `types.ts` — Versioned `PcbStudioProject` schema and migration (`migratePcbProject`).
- `renderer.ts` — Viewport math, Canvas2D grid/origin, `FpsTracker`.
- `gerber-parser.ts` — Real RS-274X / X2 Gerber & Excellon drill parser with auto-detection, drill table, bounding box, X2 net names, honest error messages.
- `gerber-writer.ts` — RS-274X + X2 Gerber writer, Excellon PTH/NPTH writer, PnP CSV, BOM CSV, SVG plot, ZIP packager (`jszip`).
- `footprints.ts` — Curated maker footprint library (all `source`, `verified: false`, `licence: "MIT"`).
- `symbols.ts` — Curated maker schematic symbol library (all `source`, `verified: false`, `licence: "MIT"`).
- `netlist.ts` — Union-Find schematic netlist, auto-annotate, ERC, BOM, incremental Update PCB from Schematic, MST ratsnest.
- `zones.ts` — Deterministic copper pour filler with clearance cutouts.
- `drc.ts` — R-tree accelerated deterministic DRC engine.
- `autorouter.ts` — Experimental 2-layer grid A* autorouter (time-limited, undoable).
- `kicad-import.ts` — S-expression parser & best-effort `.kicad_pcb` importer with honest `notImported` reporting.
- `circuit-seed.ts` — Seeds schematic symbols from Circuit Simulator parts, listing unmapped parts honestly.

## Libraries & Licences

See [`public/credits/THIRD_PARTY.md`](../../public/credits/THIRD_PARTY.md). No KiCad official libraries are bundled; users import their own `.kicad_pcb` files locally.

## Sample Files (`public/samples/pcb/`)

- `led-breakout-sample.zip` — Real RS-274X/X2 Gerber + Excellon drill set (CC0 / MIT).
- `led-breakout-sample.kicad_pcb` — Minimal real KiCad S-expression board sample (CC0 / MIT).

## Known Limits

- Copper zone filling uses a deterministic scanline band algorithm (no arbitrary polygon-boolean library bundled).
- Autorouter is **Experimental** and intended only for simple 2-layer maker boards.
- KiCad importer currently supports `.kicad_pcb` footprints, tracks, vias, nets, and `Edge.Cuts` rects/lines; KiCad zones and arcs are reported honestly under `notImported`.
- All library footprints/symbols and default design rules carry `verified: false` — always verify against manufacturer datasheets and your chosen fab's capabilities.
- Firestore rules add `pcbLibrary/symbols/{key}` and `pcbLibrary/footprints/{key}` (public read, admin write); Storage rules add owner-only `/pcb-outputs/{userId}/**` (25 MB cap).
