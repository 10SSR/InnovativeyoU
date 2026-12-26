# STUDIO_PLANNER_FIX_REPORT

## 1. Root Cause

The 3D Concept Studio Planner asked Gemini for JSON using only prompt text (`responseMimeType: "application/json"` with no schema enforcement) and validated the raw response directly against a strict Zod schema.

When a user entered an idea such as `"F1 STYLED RC CAR"`, Gemini returned reasonable hardware connection terms outside the original 5-value enum (`screw | glue | wire | snap | slot`), such as `"bolt"`, `"solder"`, `"mount"`, `"clip"`, or `"weld"`. Validation immediately failed with no normalisation, no repair attempt, and no partial salvage, and the API returned the raw Zod error string directly to the user:

> `Planner returned an invalid spec: connections.3.type: Invalid option: expected one of "screw"|"glue"|"wire"|"snap"|"slot"; ...`

Additionally:
- `part.role` was validated as a free string instead of enforcing `PART_ROLES`.
- There was no structured `needsMoreInfo` path for vague or non-hardware inputs like `"asdf"`.
- Generic structural parts useful for F1-style RC cars (`wing_plate`, `axle`, `shell_body`) were not yet in the library.

---

## 2. What Changed

### Step 1 — Constrain Output at the Source & Widen Enums
- **[spec-schema.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/spec-schema.ts)**:
  - Shared single-source enum constants: `PART_ROLES`, `CONNECTION_TYPES`, `ANIMATION_KINDS`, `AXES`, `GENERIC_PRIMITIVE_KEYS`.
  - Widened `CONNECTION_TYPES` to: `screw`, `bolt`, `glue`, `wire`, `solder`, `snap`, `slot`, `clip`, `tape`, `hinge`, `press-fit`, `other`.
  - Added `CONNECTION_TYPE_META` with a label and symbol for every connection type.
  - Enforced `role: z.enum(PART_ROLES).default("other")` in `specPartSchema`.
  - Added `plannerNeedsMoreInfoSchema`, `plannerEnvelopeSchema`, `getDesignSpecJsonSchema()`, and `getPlannerResponseJsonSchema()` generated directly from Zod v4 via `z.toJSONSchema()` with a Gemini compatibility sanitizer (strips `$schema`, converts `prefixItems` tuples to homogeneous `items` arrays, drops `additionalProperties: false`).
  - All safety checks remain untouched: sizes `[1, 2000] mm`, positions `[-5000, 5000] mm`, rotations `[-3600, 3600]`, required regex-checked unique part IDs, max 60 parts, strict `libraryKey` validation.
- **[drawing-svg.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/drawing-svg.ts)**: Added a deterministic `CONNECTIONS:` legend strip in the title block using symbols and labels from `CONNECTION_TYPE_META` for connection types used in the spec.
- **[parts-table.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/parts-table.tsx)**: Added a **Connections** summary list below the parts table displaying symbol, label, connected part labels, and free-text `note` (preserving details for `other`).
- **[builder.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/builder.ts)**: Updated the Builder system prompt to document all 12 `CONNECTION_TYPES` with their symbols and labels.

### Step 2 — Deterministic Pre-Validation Normaliser
- **[spec-normalizer.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/spec-normalizer.ts)**:
  - Runs **before** Zod validation (`normalizeSpec(rawJson)`).
  - Maps case-insensitive, trimmed connection type aliases, part role aliases, and animation kind aliases.
  - Maps unknown connection types to `other` while preserving the original word in `note` (e.g. `Original type: magnetic-lock`).
  - Maps unknown roles to `other`.
  - Converts numeric strings (including trailing unit suffixes like `"120mm"`) to finite numbers.
  - Converts explicit `cm` (`×10`) or `m` (`×1000`) unit slips to `mm` and records the conversion; never silently distorts valid mm dimensions.
  - Defaults missing optional arrays (`assumptions`, `openQuestions`, `connections`, `animations`) to `[]`.
  - Trims oversized strings (`title` 120, `summary` 600, `label` 80, `notes` 300, `note` 200).
  - Deduplicates duplicate part IDs by suffixing (`_2`, `_3`, ...).
  - Records every change in `normalizationLog`, saved on `StudioVersionDoc.normalizationLog` in [storage.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/storage.ts).

### Step 3 — Hard-Capped Repair Loop & Partial Salvage
- **[planner.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner.ts)**:
  - Calls Gemini with `responseMimeType: "application/json"` and `responseJsonSchema: getPlannerResponseJsonSchema()`.
  - Runs `normalizeSpec()` → `validateDesignSpec()`.
  - If invalid, runs up to **`MAX_PLANNER_REPAIR_ATTEMPTS = 2`** repair calls (`stage: "planner-repair"`), passing the original request, invalid JSON, and plain-language validation errors (`formatValidationErrorsPlain`).
  - Checks `checkGlobalDailyCap` before each repair call so repairs respect existing daily token caps.
  - Logs every attempt (`planner` or `planner-repair`) with real token counts and outcome to the usage ledger.
  - Before failing, attempts `tryPartialSalvage()`: only when **all** parts and their IDs/library keys are valid, drops invalid connections, animations, or notes and adds plain-language `assumptions` entries (e.g. `"Dropped 1 invalid connection entry"`).
  - Throws `PlannerValidationError` with a friendly `userMessage` and separate `technicalDetails` (never exposing raw Zod text as the primary message).
- **[admin-metrics.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/admin-metrics.ts)** & **[storage.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/storage.ts)**: Added `"planner-repair"` to `StudioUsageStage` and `RawUsageEntry.stage`.
- **API routes**: Updated [plan/route.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/api/studio/plan/route.ts), [projects/route.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/api/studio/projects/route.ts), and [revise/route.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/api/studio/projects/%5Bid%5D/revise/route.ts) to return structured `needsMoreInfo` payloads, friendly `error` + expandable `details`, and persist `normalizationLog`.
- **UI**: Updated [concept-studio-landing.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/concept-studio-landing.tsx) and [studio-project-client.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/studio-project-client.tsx) to show:
  - Friendly errors with **Try again** and **Simplify the idea** buttons.
  - Expandable **Details for support** `<details>` section holding technical details.
  - Tappable clarification suggestions when `needsMoreInfo` is returned.
  - Multi-view `<StudioDrawingSheet />` directly in the draft preview on `/workspace/studio`.

### Step 4 — Unusual Ideas & Generic F1 Parts
- Added 3 generic structural parts (`isGeneric: true`, mapped to `null` in catalogue map):
  - `wing_plate` (140×4×36 mm default, wing + endplates 3D mesh, top/front/side silhouettes)
  - `axle` (120×6×6 mm default, cylindrical rod mesh, round side silhouette)
  - `shell_body` (240×42×96 mm default, extruded profile using `THREE.ExtrudeGeometry`, cockpit silhouettes)
- Updated [catalog-map.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/parts/catalog-map.ts), [index.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/parts/index.ts), [silhouettes.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/parts/silhouettes.ts), and [factories-3d.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/parts/factories-3d.ts).

---

## 3. Alias Table (`spec-normalizer.ts`)

### Connection Types (`CONNECTION_TYPE_ALIASES`)
| Canonical Type | Label & Symbol | Accepted Aliases (case-insensitive, trimmed) |
| --- | --- | --- |
| `screw` | Screw (`⊕`) | `screw`, `screwed`, `screws`, `m2`, `m3`, `m4`, `mount`, `mounted`, `mounting`, `fasten`, `fastened`, `fastener`, `fasteners`, `fix`, `fixed`, `bracket`, `standoff`, `thread`, `threaded` |
| `bolt` | Bolt / nut (`⬡`) | `bolt`, `bolted`, `bolts`, `nut`, `nuts`, `nut-and-bolt`, `nut and bolt`, `hex`, `washer`, `machine-screw` |
| `glue` | Glue / adhesive (`◇`) | `glue`, `glued`, `adhesive`, `epoxy`, `superglue`, `hotglue`, `hot-glue`, `hot glue`, `ca`, `bond`, `bonded`, `cement`, `silicone`, `resin` |
| `wire` | Wire (`〜`) | `wire`, `wired`, `wiring`, `wires`, `jumper`, `jumpers`, `cable`, `cabled`, `cables`, `connect`, `connected`, `connection`, `lead`, `leads`, `harness`, `dupont`, `plug`, `plugged`, `connector`, `usb`, `pin`, `header` |
| `solder` | Solder (`●`) | `solder`, `soldered`, `soldering`, `weld`, `welded`, `braze`, `brazed`, `tinned`, `pcb-solder` |
| `snap` | Snap fit (`⊓`) | `snap`, `snapped`, `snap-fit`, `snap fit`, `snapfit`, `click`, `clicked`, `latch`, `latched` |
| `slot` | Slot (`▭`) | `slot`, `slotted`, `slide`, `slid`, `slide-in`, `groove`, `grooved`, `channel`, `tab`, `tabbed`, `insert`, `inserted`, `interlock` |
| `clip` | Clip (`⊃`) | `clip`, `clipped`, `clips`, `clamp`, `clamped`, `zip-tie`, `ziptie`, `zip tie`, `cable-tie`, `tie`, `tied`, `strap`, `strapped`, `retainer` |
| `tape` | Tape (`═`) | `tape`, `taped`, `velcro`, `double-sided`, `double sided`, `foam-tape`, `kapton`, `electrical-tape` |
| `hinge` | Hinge (`⊘`) | `hinge`, `hinged`, `pivot`, `pivoted`, `axle`, `joint`, `swivel`, `bearing` |
| `press-fit` | Press fit (`⇄`) | `press-fit`, `press fit`, `pressfit`, `press`, `pressed`, `friction`, `friction-fit`, `friction fit`, `fit`, `interference`, `push-fit`, `push fit` |
| `other` | Other (`·`) | `other`, `none`, `custom`, `misc`, `unknown`, plus any unrecognized string (original word preserved in `note`) |

### Part Roles (`PART_ROLE_ALIASES`)
- `controller`: `controller`, `microcontroller`, `mcu`, `board`, `brain`, `receiver`, `radio`
- `sensor`: `sensor`, `detector`, `imu`, `ultrasonic`
- `actuator`: `actuator`, `motor`, `servo`, `wheel`, `wheels`, `drive`, `drivetrain`
- `driver`: `driver`, `motor-driver`, `motor driver`, `esc`, `h-bridge`
- `power`: `power`, `battery`, `cell`, `supply`, `psu`, `switch`
- `structure`: `structure`, `structural`, `chassis`, `frame`, `body`, `shell`, `plate`, `wing`, `aero`, `aerodynamics`, `axle`, `enclosure`, `mount`
- `fastener`: `fastener`, `fasteners`, `screw`, `bolt`, `nut`, `standoff`, `hardware`
- `wiring`: `wiring`, `wire`, `cable`, `jumper`, `connector`
- `prototype`: `prototype`, `breadboard`
- `other`: `other`, plus any unrecognized value

### Animation Kinds (`ANIMATION_KIND_ALIASES`)
- `rotate`: `rotate`, `spin`, `spinning`, `turn`, `revolve`
- `oscillate`: `oscillate`, `sweep`, `swing`, `pan`, `steer`, `wiggle`
- `bob`: `bob`, `bounce`, `float`, `hover`
- `slide`: `slide`, `linear`, `move`, `shift`

---

## 4. Measured AI Call Counts (from Ledger Tests)

Measured directly from the recorded-fixture ledger in [studio-planner-fix.test.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/tests/unit/studio-planner-fix.test.ts):

| Scenario | Ledger Entries | Stages Recorded | Measured Tokens | Outcome |
| --- | --- | --- | --- | --- |
| Normal request (including F1 bug fixture with `bolted`, `soldered`, `mount`, `clipped`, `friction`, `magnetic-lock`) | **1 call** | `["planner"]` | 1,550 | `ok` (0 repair calls) |
| Repair succeeds on attempt 1 (un-normalizable negative size fixed on retry) | **2 calls** | `["planner", "planner-repair"]` | 2,750 (1,200 + 1,550) | `ok` |
| Worst-case request (persistent invalid spec after max retries) | **3 calls** (hard cap) | `["planner", "planner-repair", "planner-repair"]` | 3,000 (1,000 × 3) | `PlannerValidationError` (friendly UI) |
| Vague / gibberish idea (`"asdf"`) | **1 call** | `["planner"]` | 580 | `needs_more_info` |

---

## 5. Verification Results

- **Typecheck** (`npm run typecheck`): **PASS** (exit 0)
- **ESLint** (all changed Studio & test files): **PASS** (exit 0)
- **Unit tests** (Vitest — `studio-planner-fix.test.ts` + `studio-phase1..5.test.ts`): **PASS** (6/6 files, 29/29 tests)
- **Production build** (`npm run build`): **PASS** (exit 0, 29/29 contrast checks, 151/151 static pages)
- **Playwright E2E** (`tests/e2e/studio-concept.spec.ts` against `http://localhost:3000`): **PASS** (4/4 tests in 6.3s)
- **Live Gemini smoke test** (`POST /api/studio/plan` with `{"idea":"F1 RC CAR"}`):
  - Before schema stripping: **HTTP 400 from Gemini** (`"The specified schema produces a constraint that has too many states for serving"` caused by `minLength`/`maxLength`/`pattern`/`minItems`/`maxItems`/`minimum`/`maximum`/`const` in the Zod-generated JSON schema).
  - After stripping FSM-heavy bounds in `sanitizeJsonSchemaForGemini()` (keeping all structure, types, required fields, and `enum` constraints enforced by Gemini, with all bounds still enforced server-side by Zod): **HTTP 200**, `F1 Styled RC Car`, 11 parts, 8 connections, **1 attempt, 0 repairs, 0 normalisations needed**, 3,628 tokens.

---

## 6. Decisions for You

1. **Admin metrics card for `planner-repair`**: `admin-metrics.ts` and `storage.ts` now log and bucket `"planner-repair"` usage rows. Let me know if you want a dedicated `planner-repair` average tokens card added to `/admin/studio`.
2. **Saved `normalizationLog` visibility**: It is currently persisted per version in Firestore (`StudioVersionDoc.normalizationLog`) for internal inspection without cluttering the user UI.
3. **Commit / push**: Changes are left uncommitted locally so you can review them first.
