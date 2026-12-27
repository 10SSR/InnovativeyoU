# History Panel & Cross-Tool Persistence — Final Report

**Date:** 2026-12-28
**Branch:** `main` (uncommitted local changes awaiting user review before commit/push)

---

## 1. Summary

Built a shared, self-contained **History** system (left panel on desktop, swipeable left drawer on mobile, and a unified `/history` page) matching the true-black dark mode and `iyu-ui` kit.

- **Naming separation:** Renamed Concept Studio's per-design version button from `History (N)` to `Versions (N)` and its panel header from `Version history` to `Versions` (`src/components/studio/studio-project-client.tsx`). The new left panel is **History** = the list of all designs/chats/projects across the tool.
- **No bluff data:** Empty states show a friendly prompt and a creation button. Zero fake or sample history items are ever inserted.
- **No paid services:** Uses only Firebase/Firestore already configured + browser IndexedDB for guests and offline queuing. 30-day purge uses lazy cleanup on load (no paid Cloud Functions/Blaze scheduler).
- **Self-contained for future Workspace redesign:** `<HistoryPanel />` (`src/components/history/history-panel.tsx`) owns its own collapsed state, drawer, search, grouping, keyboard navigation, menus, and skeleton/retry states with no hard-coded page layout assumptions.

---

## 2. Shared Data Model & Security Rules (Phase 1)

- **Firestore schema:**
  - List metadata: `users/{uid}/history/{itemId}` — `{ id, tool, title, summary, thumbnail, createdAt, updatedAt, lastOpenedAt, pinned, deletedAt, schemaVersion, payloadRef, payloadSizeBytes, source, extra }`
  - Large payload subcollection: `users/{uid}/history/{itemId}/payload/main` — `{ schemaVersion, updatedAt, data }` (never fetched by list queries)
- **Rules (`firestore.rules`):** Added `match /users/{userId}/history/{itemId}` and nested `match /payload/{payloadId}`, both strictly `allow read, write: if isOwner(userId);`.
- **Multi-tab & multi-device sync:** `BroadcastChannel` (`iyou_history_sync_v1`) keeps open tabs synchronized; `updatedAt` last-write-wins merges local IndexedDB and remote Firestore on load and open.
- **Offline safety:** Writes always land in IndexedDB first (`pendingSync: true` for signed-in users when offline or on transient Firestore error/quota limit), retry silently on `online` events and reloads, and never show raw error text.
- **Core files:**
  - `src/lib/history/types.ts`
  - `src/lib/history/limits.ts`
  - `src/lib/history/grouping.ts`
  - `src/lib/history/search.ts` (reuses weighted Damerau-Levenshtein, phonetic, and trigram primitives from `src/lib/search/typo.ts`)
  - `src/lib/history/idb-store.ts`
  - `src/lib/history/firestore-store.ts`
  - `src/lib/history/sync.ts`
  - `src/lib/history/ask-iu-overlay.ts`
  - `src/lib/history/registry.ts`
  - `src/hooks/use-history.ts`
  - `src/components/history/history-panel.tsx`
  - `src/components/history/history-tool-icon.tsx`
  - `src/components/history/all-history-client.tsx`
  - `src/app/history/page.tsx`

---

## 3. Limits (Honest & Visible)

| Limit | Value | User-facing behavior |
| --- | --- | --- |
| Signed-in items | **200 active items** | Shows `"History is full — delete old items to save more"`, refuses new saves cleanly, never drops existing items |
| Guest items | **10 active items** (IndexedDB on device) | Shows `"Guest history is full (10 items) — delete old items or sign in to save up to 200."` + calm sign-in note |
| Payload size | **1 MB** UTF-8 JSON per item | Rejects oversized payload cleanly with honest message |
| Thumbnail size | **40 KB** data URL / path | Drops oversized thumbnail silently to `null` (never breaks save) |
| Autosave debounce | **2 seconds** after edits | Small `"Saving…"` / `"Saved"` / `"Offline · saved locally"` indicator, no popups |
| Soft delete retention | **30 days** | Moves to **Recently deleted** with immediate **Undo** toast and **Restore** action; lazy cleanup purges items older than 30 days on load |

---

## 4. Connected Tools (9) vs Skipped Tools (8)

### Connected (`src/lib/history/adapters/*`)

| Tool | Route | Schema | Thumbnail | Notes |
| --- | --- | --- | --- | --- |
| **3D Concept Studio** | `/workspace/studio` & `/workspace/studio/[id]` | v2 (migrates v1 `{ spec }` / `{ project, version }`) | Compact isometric SVG data URL | Stores full specs, versions, selected variant, active tab (`drawing`/`3d`, `parts`/`tree`/`params`). Restores via `sessionStorage` + History IndexedDB/Firestore fallback. |
| **Ask IU Chats** | `/ai` | v1 | Icon tile | Reuses existing `/api/ai/conversations` directly (no duplicate copy of messages). Local overlay adds pin/soft-delete/Undo without changing `ai_conversations` schema. |
| **PDF Guides** | `/account/guides` | v1 | Icon tile | Stores/reads metadata & JSON only (never PDF bytes). Adds `"Download PDF again"` menu action calling `/api/guides/[id]/download`. |
| **Circuit Simulator** | `/workspace/tools/circuit-sim` | v1 | Mini circuit SVG data URL | Saves parts, wires, board, hex code, name; restores via `?historyId=...`. |
| **PCB Studio** | `/workspace/tools/pcb-viewer` | v1 | Mini PCB SVG data URL | Saves full `PcbStudioProject`, active tab, unit, grid; reuses `migratePcbProject`. |
| **Print Prep** | `/workspace/tools/print-prep` | v1 | Icon tile | Saves parametric enclosure `ModelParams`, reference board, printer bed, layer height, infill (omits raw binary imported meshes to stay under 1 MB). |
| **Blocks** | `/workspace/tools/blocks` | v1 | Icon tile | Saves visual block sequence, title, and language (`arduino` / `micropython`). |
| **DXF Export** | `/workspace/tools/dxf-export` | v1 | Mini plate SVG data URL | Saves parametric chassis plate dimensions, hole size, inset, kerf compensation. |
| **Report & Viva Prep** | `/workspace/tools/report` | v1 | Icon tile | Saves report title, objective, BOM, calculations, tests, lessons, and viva draft text. |

### Skipped (with reasons)

| Tool | Route | Reason |
| --- | --- | --- |
| Calculators | `/workspace/tools/calculators` | One-shot engineering calculators; no project state worth reopening. |
| Strength Check | `/workspace/tools/strength-check` | Single-formula beam/bracket sizing check with no multi-item project concept. |
| PID Lab | `/workspace/tools/pid-lab` | Interactive slider tuning sandbox with immediate code output and no saved project model. |
| Arm Lab | `/workspace/tools/arm-lab` | Single-screen IK and torque calculator without multi-part project state. |
| Robot Arena | `/workspace/tools/robot-arena` | Live physics sandbox driven by built-in arena presets; pose/trail state is ephemeral. |
| Camera Lab | `/workspace/tools/camera-lab` | Live webcam/device HSV color tracking lab bound to local camera hardware. |
| Controller & Telemetry | `/workspace/tools/controller` | Live hardware telemetry and emergency-stop console; ephemeral session state. |
| Compatibility Checker | `/compatibility` | One-shot compatibility lookup across selected parts. |

---

## 5. Cross-Tool Page & Navigation Links (Phase 5)

- **`/history`** (`src/app/history/page.tsx` + `src/components/history/all-history-client.tsx`): lists items across all connected tools with tool filter chips, typo-tolerant search, grouping, and row actions.
- **Profile menu** (`src/components/layout/topbar.tsx`): added `History` link (`data-testid="account-menu-history"`) next to `Orders` and `Account`.
- **Workspace Command Deck** (`src/components/workspace/command-deck.tsx`): added `All history` link (`data-testid="ws-all-history"`) next to `Engineering Tools`.

---

## 6. Verification Results & Proof Screenshots

### Unit Tests (`vitest`)
- `tests/unit/history-system.test.ts` — 12/12 passed (grouping, relative time, purge countdown, typo-tolerant search, 200 user limit refusing 201st & losing nothing, 10 guest limit, 40 KB thumbnail cap, 1 MB payload cap, LWW `updatedAt`, 30-day expiration, guest → account one-time deduplicated import, cross-user isolation, offline `pendingSync` retention).
- `tests/unit/history-adapters.test.ts` — 3/3 passed (9 registered adapters, skipped tool reasons, SVG thumbnails ≤ 40 KB, `migrate()` for older schema versions across 7 adapters).
- `tests/unit/history-firestore-rules.test.ts` — 2/2 passed (statically verifies committed `firestore.rules` blocks & owner predicate semantics).

### Playwright E2E Proofs (`scripts/verify-history-playwright.mjs` → `docs/history/`)
**17/17 checks passed** (against live `http://localhost:3000`):
- `01-studio-created-and-history.png` — Create `"bionic hand"` in Concept Studio; appears in left History with isometric SVG thumbnail.
- `02-studio-reloaded-restored.png` — Reload page and reopen from History; design state restored.
- `03-rename-pin-undo-restore.png` — 3 created designs, renamed (`"Night Hero Car"`), pinned (`PINNED` group), soft-deleted with Undo toast, deleted again, expanded `Recently deleted (1)`, restored.
- `04-typo-search.png` — Misspelled search `"binoic hnd"` finds `"bionic hand"`.
- `05-mobile-drawer.png` — Mobile `390×844` drawer opens on top of header (`z-[140]`), rounded true-black dark UI, closes on swipe left.
- `06-all-history-page.png` — `/history` unified list in true-black dark mode with tool filter chips and thumbnails.
- `07-ask-iu-history.png` — Ask IU renders shared left `<HistoryPanel tool="ask-iu" />` cleanly without duplicate toggle button.
- `08-circuit-sim-history.png` — Circuit Simulator with left History panel.
- `09-pcb-studio-history.png` — PCB Studio with left History panel.
- `10-guest-limit-banner.png` — Guest limit full banner (`"Guest history is full (10 items) — delete old items or sign in to save up to 200."`).
- Context B isolated check: sees `0` items from Context A.
- Offline toggle check: displays `"Offline · saved locally"` and recovers on reconnect.

*(Full run JSON saved in `docs/history/manifest.json`.)*

### Build, Typecheck & Lint
- Contrast check: 29/29 passed.
- TypeScript (`npm run typecheck`): 0 errors.
- ESLint on all new History files: 0 errors. *(Pre-existing lint errors in untouched lines of `topbar.tsx` and `command-deck.tsx` were intentionally left untouched to keep the diff surgical.)*
- Production build (`npm run build`): 165/165 static/partial-prerender pages generated (including `/history`). *(4 pre-existing Turbopack dynamic-fs warnings remain in unrelated files.)*

---

## 7. What Is Not Done / Environment Limitations

1. **Live Firebase Emulator rules execution:** Neither Java nor Firebase CLI emulator is installed locally, so `tests/unit/history-firestore-rules.test.ts` statically verifies `firestore.rules` rather than running `@firebase/rules-unit-testing` against a live emulator process.
2. **Live production Firestore & real multi-account browser sign-in:** `GEMINI_API_KEY` is unset locally (Concept Studio used deterministic archetype fallback during Playwright runs), and live Firestore returned `8 RESOURCE_EXHAUSTED: Quota exceeded.` throughout this session. Signed-in 200-item limit enforcement and guest→account one-time deduplicated import are covered in unit tests (`tests/unit/history-system.test.ts`); browser E2E tested real guest IndexedDB flows plus two isolated browser contexts.
3. **Scheduled server-side purge job:** Intentionally omitted to avoid paid Cloud Functions/Blaze billing; replaced by lazy cleanup on load (30-day threshold) in both IndexedDB and Firestore client code.
4. **Pre-existing lint errors** inside untouched lines of `src/components/layout/topbar.tsx` and `src/components/workspace/command-deck.tsx` were not refactored.
5. **No git commit or push performed:** Awaiting explicit user confirmation.
