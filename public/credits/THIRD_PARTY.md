# Third-Party Libraries, Licences & Attribution — PCB Studio

All third-party libraries bundled in the repository and used by PCB Studio:

| Library | Version | Licence | Purpose |
|---|---|---|---|
| `three` | `^0.187.0` | MIT | Lazy-loaded 3D PCB board viewer (`src/components/pcb/pcb-3d-view.tsx`) |
| `@types/three` | `^0.187.0` | MIT | TypeScript definitions for Three.js |
| `jszip` | `^3.10.2` | MIT (or GPL-3.0 dual; used under MIT) | Opening uploaded Gerber `.zip` archives and building manufacturing output `.zip` packages |
| `lucide-react` | `^1.84.0` | ISC | Toolbar and UI icons |
| `zustand` | `^5.1.0` | MIT | Already installed in workspace |
| `zod` | `^4.6.7` | MIT | Project file and API payload validation |
| `next` / `react` | `16.4.6` / `19.3.0` | MIT | Application framework |

## Original / In-House Modules (No External Runtime Dependency)

The following PCB Studio engines are written from scratch in TypeScript under `src/lib/pcb/` so there are no extra licence obligations, supply-chain dependencies, or bundle bloat:

- **Units & Geometry kernel** (`units.ts`, `geometry.ts`) — exact nm-integer coordinates, shapes, distances, polygon area/winding, offsetting, clipping.
- **Spatial index** (`rtree.ts`) — 2D R-tree for hit-testing, DRC queries, and viewport culling.
- **Command stack** (`commands.ts`) — unlimited in-session undo/redo.
- **Gerber RS-274X / X2 & Excellon parser and writer** (`gerber-parser.ts`, `gerber-writer.ts`).
- **Curated maker symbol & footprint libraries** (`symbols.ts`, `footprints.ts`) — original parametric definitions derived from standard IPC/JEDEC/Arduino public dimensions; all entries explicitly marked `verified: false` until checked against manufacturer datasheets.
- **Zone copper pour & thermal relief generator** (`zones.ts`).
- **Deterministic DRC & ERC engines** (`drc.ts`, `netlist.ts`).
- **Experimental grid A* autorouter** (`autorouter.ts`).
- **KiCad S-expression importer** (`kicad-import.ts`) — parses user-supplied `.kicad_pcb`, `.kicad_sch`, `.kicad_sym`, and `.kicad_mod` files locally in the browser; no KiCad official library assets are bundled.

## Sample Files (`public/samples/pcb/`)

- `led-breakout-sample.zip` — Original real RS-274X/X2 Gerber + Excellon drill set created for InnovativeyoU PCB Studio testing and demonstration. **Licence:** CC0 1.0 Universal (Public Domain Dedication) / MIT.
- `led-breakout-sample.kicad_pcb` — Original minimal KiCad 7/8 S-expression `.kicad_pcb` sample created for import testing. **Licence:** CC0 1.0 Universal / MIT.
- No files from KiCad's official symbol/footprint libraries (CC-BY-SA 4.0) are redistributed inside this repo. Users may import their own `.kicad_sym` / `.kicad_mod` / `.kicad_pcb` / `.kicad_sch` files locally.
