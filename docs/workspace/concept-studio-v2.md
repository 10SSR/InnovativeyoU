# 3D Concept Studio v2 Architecture Guide

## Overview

Concept Studio v2 separates **planning** (AI archetype + parameters), **layout generation** (deterministic TypeScript), **3D assembly** (instant AI-free Three.js), and **CAD 2D drawing** (real mesh crease-edge projection + DXF export).

- Label kept everywhere: **"Concept model. Sizes are approximate."** / **"Concept drawing. Sizes are approximate."**
- Builder AI is optional (**Enhance with AI**); direct assembly is always the default 3D path.

## Core Modules

| Module | File | Purpose |
| --- | --- | --- |
| Direct Assembler | `src/lib/studio/direct-assembler.ts` | Builds Three.js scene straight from `DesignSpec`, adds CAD crease edges, runs scene checks (`not_empty`, `all_parts_present`, `finite_transforms`, `size_tolerance`, `labels_match`, `budgets`), auto-frames camera, applies 5 display modes. |
| Error Boundary | `src/components/studio/viewer-error-boundary.tsx` | Isolates WebGL/viewer crashes with Back to drawing, Rebuild, Open parts list, and Details (with reference ID). |
| Drone & Robotics Pack | `src/lib/studio/parts/drone-and-robot-pack.ts` + `factories-3d-cad.ts` | 21 drone/multirotor parts + 13 robotics/mechanical parts, each with `verified: false`, `source`, and `estimatedMassG`. |
| Archetypes Engine | `src/lib/studio/archetypes.ts` | 8 archetypes (`quadcopter`, `rc_car`, `rover_4wd`, `line_follower`, `robot_arm_2dof_3dof`, `pan_tilt_camera`, `hexapod_basic`, `generic`), parameter sliders, layout generators, suitability repairs, prop clearance, CW/CCW balance, mass & CG estimates. |
| 2D Drawing Engine | `src/lib/studio/drawing-engine-3d.ts` | Projects real `EdgesGeometry` crease edges into third-angle SVG sheets (A3/A4, scale presets, zone marks, third-angle symbol, overall dims matching 3D bounds). |
| DXF Exporter/Parser | `src/lib/studio/drawing-dxf.ts` | Standards-compliant ASCII DXF (AC1009 / R12) with layers `VISIBLE`, `HIDDEN`, `CENTRE`, `DIMENSION`, `TEXT` plus an independent parser for round-trip tests. |
| 3D Viewer | `src/components/studio/studio-3d-viewer.tsx` | Studio lighting, ground shadow, axes gizmo, 5 display modes, 7 preset views, Persp/Ortho toggle, measure tool, section plane, smart explode, part hide/isolate, GLB/STL/OBJ/PNG exports, keyboard shortcuts. |

## How to Add a New Part

1. Add the part definition and `EXTENDED_PART_META` entry (`estimatedMassG`, `source`, `verified: false`) in `src/lib/studio/parts/drone-and-robot-pack.ts`.
2. Add its 2D silhouette entry to `EXTRA_SILHOUETTES` in the same file.
3. Add a `case "<key>":` geometry builder in `src/lib/studio/parts/factories-3d-cad.ts`.
4. Add unit coverage in `tests/unit/studio-upgrade-v2.test.ts` verifying it yields `>= 1` mesh with finite bounds.

## How to Add a New Archetype

1. Add the ID to `ArchetypeId` and define its `params`, `requiredRoles`, and `disallowedLibraryKeys` in `ARCHETYPES` inside `src/lib/studio/archetypes.ts`.
2. Add a layout generator branch in `generateArchetypeSpec()`.
3. Add keyword matching in `detectArchetypeFromIdea()`.
4. Add a soak test idea in `tests/unit/studio-upgrade-v2.test.ts`.
