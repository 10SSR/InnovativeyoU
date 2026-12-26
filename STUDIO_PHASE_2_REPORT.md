# STUDIO_PHASE_2_REPORT.md — 2D Drawing & Approve/Revise

## Shipped
- **Deterministic SVG renderer (`src/lib/studio/drawing-svg.ts`)**:
  - Third-angle orthographic projection: **Top**, **Front**, **Right Side**, plus **Isometric** view.
  - Solid visible edges, dashed hidden lines (with occlusion check), centre lines for round parts.
  - Overall W/H/D dimension lines (`≈ mm`), optional per-part sizes toggle, numbered callout balloons matching the parts table.
  - Title block with project title, version number, date, units (`mm`), approximate scale, and `"Concept drawing. Sizes are approximate."`
  - Light/dark theme support and byte-for-byte determinism.
- **Interactive Drawing Sheet (`src/components/studio/drawing-sheet.tsx`)**:
  - Zoom (`+`, `-`, Reset), drag pan, toggles for Front/Top/Side/Iso, Dims, Part sizes, Hidden lines, Grid.
  - Export **SVG** and **PDF** (via `jspdf`).
  - Clickable part silhouettes and callout balloons synchronized with the Parts Table.
- **Revise & Approve API routes**:
  - `POST /api/studio/projects/[id]/revise`: Planner AI returns a full updated DesignSpec, validates it, saves a new version, computes plain-language "What changed" diff.
  - `POST /api/studio/projects/[id]/approve`: Locks the chosen version as `approvedVersion`.
- **Workspace UI (`src/components/studio/studio-project-client.tsx`, `/workspace/studio/[id]`)**:
  - 3-column desktop layout (Parts | Drawing | Chat "Tell IU what to change") and mobile tabs (Drawing, Parts, Chat).
  - Undo/redo version navigation, version history drawer with "Restore this version".
  - Tappable `openQuestions` suggestions in chat.
  - Clear **Approve and build 3D** button.
- **Unit tests**: `tests/unit/studio-phase2.test.ts` (4/4 passed).

## Not Done / Deferred to Later Phases
- Wiring "Approve and build 3D" into the live Builder + Checker + Reviewer repair loop and interactive 3D view (Phases 3 & 4).
- Playwright E2E coverage (added in final verification phase).

## Measured Results
- `npx vitest run tests/unit/studio-phase1.test.ts tests/unit/studio-phase2.test.ts`: **10 passed / 0 failed**.
