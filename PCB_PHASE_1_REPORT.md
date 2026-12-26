# PCB Studio — Phase 1 Report (Core Engine)

## Built

- `src/lib/pcb/units.ts` — Exact nm integer conversions (`NM_PER_MM = 1_000_000`, `NM_PER_MIL = 25_400`), grid snapping, coordinate formatting, presets.
- `src/lib/pcb/geometry.ts` — `Vec2`, `BBox`, point/segment distance, segment intersection, polygon area/winding, point-in-polygon, miter-clamped polygon offsetting, rounded rect & circle generators, 45° routing elbows, closed-outline loop checker.
- `src/lib/pcb/rtree.ts` — Zero-dependency deterministic 2D R-tree with STR-like bulk load, dynamic insert/split, and bbox search.
- `src/lib/pcb/commands.ts` — Unlimited in-session undo/redo `CommandStack<T>`.
- `src/lib/pcb/types.ts` — Versioned `PcbStudioProject` (`schemaVersion: 1`), `LAYER_META`, `MASK_COLORS`, `TYPICAL_DESIGN_RULES_PRESET` (`verified: false`), `DEFAULT_PREORDER_CHECKS`, `createEmptyProject`, `migratePcbProject`.
- `src/lib/pcb/renderer.ts` — Viewport math (`screenToWorld`, `worldToScreen`, `zoomAtScreenPoint`, `fitViewportToBBox`, `visibleWorldBBox`), Canvas2D dot grid & origin crosshair, `FpsTracker`.
- `tests/unit/pcb/core.test.ts` — 9 tests covering units, geometry, 2000-item R-tree, 20-step undo/redo, project migration.

## Gate Status

- **Unit tests:** 9/9 passed (first run had an index typo in the test assertion expecting `t1` instead of `t51` at y=2; fixed).
- Proceeding to **Phase 2: Gerber Viewer (parser, writer, real samples)**.
