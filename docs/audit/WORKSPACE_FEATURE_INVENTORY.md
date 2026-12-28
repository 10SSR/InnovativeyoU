# Workspace Feature Inventory (Starting Point for Workspace Redesign)

Generated: 2026-12-28
Source registry: [features.registry.ts](../../src/features/features.registry.ts)
Note: No UI redesign was started during this audit. Use this inventory to map tools, routes, controls, and statuses into the upcoming Workspace redesign.

---

## Summary by Tool

| Tool Group | Route(s) | Status | Auth Required | Key Controls & Notes |
|---|---|---|---|---|
| **Concept Studio** | `/workspace/studio`, `/workspace/studio/[id]` | **WORKS** (deterministic without API key) | Landing public; project route signed-in | Idea input, samples, 2D Drawing sheet (A3/A4, scale, Dims, Hidden, Centre, Balloons, zoom/pan/reset, SVG/DXF/PDF exports), Parts/Tree/Params tabs, Chat revisions, separated `Rebuild 3D`, `Enhance with AI`, `Approve & view 3D`, Share, in-page Delete confirm, Undo/Redo, Versions, 3D Viewer (presets, Persp/Ortho, display modes, Labels, Measure, Explode, Section, GLB/STL/OBJ export). |
| **Ask IU** | `/ai`, `/assistant` | **WORKS** (mocked/stream UI; live replies require `GEMINI_API_KEY`) | Public (guest quota) / Signed-in | Prompt input, Send, Stop (`AbortController`), New chat, shared History panel, starter chips, Create PDF guide, Save to Project, Add to parts list (coming-soon mode), Guest signup gate. |
| **Guides / PDF** | `/account/guides`, `/api/guides` | **WORKS** (unit-tested PDF pipeline) | Signed-in | Download PDF, delete guide, history list, daily limit readout. Needs `GEMINI_API_KEY` for live generation. |
| **Circuit Simulator** | `/workspace/tools/circuit-sim` | **WORKS** | Public (local) / Sync signed-in | Part bin search/place, board selector (Uno/Nano), Examples, Run/Pause, Step, Reset, speed selector, Undo/Redo, Rotate/Flip/Duplicate/Delete, live wire states, SVG/JSON/CSV netlist exports, RC analog solver tab, History panel. |
| **PCB Studio** | `/workspace/tools/pcb-viewer` | **WORKS** | Public (local) / Sync signed-in | 4 tabs: Schematic editor (ERC, annotate, update PCB), PCB Layout (routing, vias, zones, DRC, autorouter, KiCad import), Gerber Viewer (RS-274X/X2, drill table, flip, measure), 3D Board View, Save JSON, Fab ZIP export, Undo/Redo, History panel. |
| **Print Prep** | `/workspace/tools/print-prep` | **WORKS** | Public (local) / Sync signed-in | Parametric enclosure builder, board selection, filament defaults, bed sizing, planar G-code slicer, estimates disclaimer, History panel. |
| **Arm Lab** | `/workspace/tools/arm-lab` | **WORKS** | Public | Planar forward kinematics, add/remove links (up to 6), servo torque checks, 2-link IK solver. |
| **Blocks** | `/workspace/tools/blocks` | **WORKS** | Public (local) / Sync signed-in | Visual block builder emitting Arduino C++ / MicroPython starter code, History panel. |
| **Calculators** | `/workspace/tools/calculators` | **WORKS** | Public | 12 engineering calculators (drive torque, wheel speed, battery runtime, regulator heat, wire drop, drone T/W, 2-link arm torque, LED resistor, voltage divider, ADC, PWM, RC time constant). |
| **Camera Lab** | `/workspace/tools/camera-lab` | **WORKS** | Public | Local-only HSV blob detection on synthetic target or uploaded image + starter OpenCV Python snippet. |
| **Controller & Telemetry** | `/workspace/tools/controller` | **WORKS** (fixed fake RX bug) | Public | Drive pad, throttle/steer sliders, emergency STOP, loopback mock toggle (honestly logs `[offline]` when disconnected), Arduino serial parser snippet. |
| **DXF Export** | `/workspace/tools/dxf-export` | **WORKS** (fixed HEADER/TABLES) | Public (local) / Sync signed-in | Parametric chassis plate SVG/DXF export with kerf & hole sizing, standards-compliant AC1009 HEADER + TABLES + ENTITIES, History panel. |
| **PID Lab** | `/workspace/tools/pid-lab` | **WORKS** | Public | Plant selector, presets (Too slow / Oscillating / Well tuned), P/I/D sliders, SVG response chart, generated Arduino/MicroPython code. |
| **Report & Viva Prep** | `/workspace/tools/report` | **WORKS** (live Viva needs `GEMINI_API_KEY`) | Public (local) / Sync signed-in | Structured report editor, Markdown & PDF download, History panel, AI Viva draft button. |
| **Robot Arena** | `/workspace/tools/robot-arena` | **WORKS** | Public | Maze/line/sumo presets, avoid/line/spin strategies, ultrasonic ray visualization, Run/Pause/Reset. |
| **Strength Check** | `/workspace/tools/strength-check` | **WORKS** | Public | Cantilever, simply supported, torsion, bolt shear checks with Z-layer knockdown factor. |
| **History** | `/history` | **WORKS** | Guest (local, 10 cap) / Signed-in | Unified History panel across 9 tools, tool filter tabs, search, rename, pin, duplicate, soft-delete/restore, PDF redownload hook. |
| **Workspace Command Deck** | `/workspace`, `/workspace/[id]` | **WORKS** (fixed NDJSON stream bug) | Public deck / Signed-in projects | Project list, create project, Command Deck launcher, IU Core chat bar (fixed to read NDJSON stream), tools launcher link. |
| **Shop (Coming Soon)** | `/shop`, `/kits`, `/kits/build`, `/categories`, `/search`, `/products/[slug]`, `/parts-list` | **WORKS** (coming-soon mode verified) | Public | Coming-soon badges, My Parts List (copy/CSV/share/print), Notify Me waitlist, Compare tray, Compatibility Checker. Zero `₹` prices, cart, delivery estimate, or JSON-LD price leaks. `/cart` & `/wishlist` redirect cleanly. |
| **Community** | `/community`, `/community/explore`, `/community/search`, `/community/qa`, `/community/onboarding`, `/community/notifications` | **WORKS** (fixed onboarding hydration error) | Browse public / Actions signed-in | Feed, Create post modal, Explore, Search, Q&A, Onboarding & Profile editor, Reports. Phase 2/3 pages honestly marked coming soon (`groups`, `messages`, `challenges`, `demos`). |
| **Custom Projects** | `/custom`, `/custom/new`, `/print`, `/pcb` | **WORKS** (`/pcb` shows honest Coming soon + PCB Studio link) | Form public / Sync signed-in | Custom build & 3D print quote request form with client-side STL parser. `/pcb` no longer returns 404. |
| **Account & Auth** | `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password`, `/account`, `/account/orders`, `/account/guides`, `/account/custom` | **UNVERIFIED (signed-in writes skipped to protect real data)** | Auth pages public / Account protected | Redirects signed-out users to `/sign-in?next=...` cleanly. Needs dedicated test user account for live CRUD verification. |
| **Admin** | `/admin`, `/admin/shop`, `/admin/shop-waitlist`, `/admin/studio`, `/admin/studio/traces`, `/admin/custom`, `/admin/pins`, `/admin/blueprints`, `/admin/reliability`, `/admin/review-board`, `/admin/community/reports` | **UNVERIFIED (admin writes skipped to protect real data)** | Admin only | Redirects signed-out/non-admin users to `/sign-in?next=...` cleanly. Needs dedicated test admin account for live panel verification. |

---

## Redesign Grouping Suggestion (Data Only — Do Not Implement Yet)

1. **Design**: Concept Studio, Strength Check, Calculators
2. **Electronics**: Circuit Simulator, PCB Studio, Compatibility Checker
3. **Code & Control**: Blocks, Camera Lab, Controller & Telemetry
4. **Simulate**: Robot Arena, PID Lab, Arm Lab
5. **Make & Export**: Print Prep, DXF Export, Custom 3D Prints, Custom PCB (coming soon)
6. **Plan & Document**: Ask IU, Guides / PDF, Report & Viva Prep, Project Workspace, All History
