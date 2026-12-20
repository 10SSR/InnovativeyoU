# 3D Studio & Print Preparation Architecture & Licences

## Viewport & Geometry Kernel
- **Three.js** (`three` + `@types/three`) — **MIT Licence**.
- **JSZip** (`jszip`) — **MIT Licence** (used for `.3mf` archive packaging and import).
- Lazy-loaded via `next/dynamic(..., { ssr: false })` so the Command Deck landing page loads zero WebGL/3D code.

## Parametric Modelling & In-Browser Slicer
- `src/lib/workspace/studio3d/cad-kernel.ts`: 2D sketch + `ExtrudeGeometry` with corner fillet, parametric enclosure generator, reference board AABB collision checks, exact signed-tetrahedron volume (`mm³`), and STL/OBJ/3MF import/export.
- `src/lib/workspace/studio3d/slicer.ts`: Z-layer FDM G-code slicer (`G28`, `M104`, `M140`, `G1 X Y Z E`, `M84`), printer bed fit & wall thickness checks, and filament weight/time/cost estimates.
