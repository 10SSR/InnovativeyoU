# MINI_PHASE_0_REPORT.md — Inspect & Shared Shell

## Existing Infrastructure Reused
- **Workspace shell & theme:** Reused `[data-theme="workspace"]` and existing light/dark CSS variables (`--surface`, `--background`, `--border`, `--primary`, `--muted`).
- **Simulation & CAD foundations:** Reused `avr8js`, `src/lib/workspace/sim/parts-library.ts` (20 simulation parts), `src/lib/workspace/sim/analog-solver.ts`, `src/lib/workspace/studio3d/cad-kernel.ts`, `src/lib/workspace/studio3d/slicer.ts`.
- **Design Checks & Parts:** Reused `src/lib/workspace/rules/` and `src/lib/studio/parts/`.
- **PDF & Docs:** Reused `jspdf` / `src/lib/guides/pdf-renderer.ts`.

## Shipped in Phase 0
- Tool Registry (`src/lib/mini/registry.ts`) listing all 14 tools across 7 groups with `mobileSupport`, `status`, `jsBudgetKb`, and `honestNote`.
- Shared materials & servo typical-value library (`src/lib/mini/materials.ts`) with `source` and `verified: false` on every constant.
- Shared `MiniToolFrame` (`src/components/mini/tool-frame.tsx`) with top bar, undo/redo, Add to project, Help ("How this works and what it can't do"), Share, gentle mobile banner, and mobile bottom tabs.
- Launcher page (`src/components/mini/tools-launcher.tsx`, `/workspace/tools`) and **Tools** button in the Workspace Command Deck top bar.
- Standalone + project tool-state persistence API (`GET/PUT /api/workspace/tools/[toolKey]/state`) using `projects/{id}/toolState/{toolKey}` and `toolOutputs`.
- Updated `src/proxy.ts` so `/workspace/tools/*` works in standalone mode without forcing sign-in.
- Updated `firestore.rules` with owner-only `arenas` & `controllerLayouts`, public-read / admin-write `partsData` & `materials`.
