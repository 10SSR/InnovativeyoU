# PCB Studio — Phase 0 Report (Inspect & Plan)

## What Was Found Today

- **Old PCB Viewer** (`src/components/mini/pcb-viewer-client.tsx`): 103-line mock-up displaying a hard-coded SVG (`SAMPLE PREVIEW · 70×50 mm`) with two colored lines, four circles, layer checkboxes, and a 5-item checklist. No file opening, no Gerber rendering, no editing.
- **Route:** `/workspace/tools/pcb-viewer` (`src/app/workspace/tools/pcb-viewer/page.tsx`).
- **Registry:** `src/lib/mini/registry.ts` defines `pcb-viewer` under group `"Electronics"` with `mobileSupport: "Best on a laptop"`.
- **Custom PCB route:** `/pcb` redirects to `/custom/new?type=custom-pcb` (feature-flagged, untouched).
- **Reusable Workspace Infrastructure:**
  - `src/components/mini/tool-frame.tsx` (design language & layout conventions)
  - `src/app/api/workspace/tools/[toolKey]/state/route.ts` (persists `projects/{id}/toolState/{toolKey}` and `projects/{id}/toolOutputs/{id}`)
  - `src/lib/workspace/sim/canvas/netlist.ts` & `parts-catalog.ts` (Circuit Simulator parts & netlist)
  - `src/lib/workspace/rules/engine.ts` (Design Checks engine)
  - `src/app/globals.css` (design tokens, light/dark mode `--bg`, `--surface`, `--border`, `--primary`, `--accent`, `--success`, `--warning`, `--danger`)
  - Already installed packages: `three` (`^0.187.0`), `jszip` (`^3.10.2`), `lucide-react`, `zustand`, `zod`, `vitest`, `@playwright/test`.

## Plan & Libraries / Licences

- **No extra npm dependencies required.** Writing clean, exact-nm TypeScript kernels in `src/lib/pcb/` avoids dependency bloat and keeps licences 100% clear. All third-party libs & licences recorded in `public/credits/THIRD_PARTY.md`.
- **No KiCad official libraries bundled.** Users can import their own `.kicad_sym`, `.kicad_mod`, `.kicad_pcb`, `.kicad_sch` locally via our S-expression parser. Our curated maker library uses original geometry and carries `source`, `verified: false`, and `licence: "MIT"`.
- **Storage & Rules:** Reuse existing `projects/{id}/toolState/pcb` and `projects/{id}/toolOutputs/{id}`. Add `pcbLibrary/symbols/{key}` and `pcbLibrary/footprints/{key}` rules in `firestore.rules` (public read, admin write) and owner-only PCB storage path rules in `storage.rules`.
- **Proof Directory:** `docs/workspace/pcb-proof/`.

## Gate Status

- Inspection complete. Proceeding immediately to **Phase 1: Core engine**.
