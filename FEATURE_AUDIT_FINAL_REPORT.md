# Feature Audit Final Report — InnovativeyoU

Date: 2026-12-28
Scope: Phases 0–6 (Inventory, Real Behavior Audit, Concept Studio Deep Audit, Other Tools, Root-Cause Fixes, Permanent CI Guards, Reports).
Server used during audit: `http://localhost:3000` (`next dev`, because `.env.local` leaves `GEMINI_API_KEY` empty and `instrumentation.ts` blocks `next start` without it).

---

## Needs Your Decision (Read First)

1. **Live AI key (`GEMINI_API_KEY`) is empty in `.env.local`.**
   - Live Gemini diversity calls (Concept Studio AI rung, Ask IU live chat, PDF guide AI generation, Viva Prep) could **not** run against real Gemini. All AI code paths were tested via mocks/fallbacks. Add a key to `.env.local` if you want to run live Gemini checks or `next start` locally.
2. **Signed-in & Admin Firestore mutations were NOT run against real data.**
   - `.env.local` points at live Firebase credentials with no local emulator configured in `firebase.json`. To protect real user data, account edits, delete-account, community posts/likes/comments, and admin CRUD were not executed against Firestore. Provide a dedicated test account or enable the Firebase emulator to run those live.
3. **Duplicate `/assistant` route vs `/ai`.**
   - Both render `AssistantPanel` (now visually identical after adding `data-theme="ai"` to `/assistant/page.tsx`). Keep `/assistant` as an alias for bookmarks, or redirect `/assistant` → `/ai`?
4. **`/pcb` route behavior.**
   - Previously returned HTTP 404 (plus a Next.js dev `instant` error) because `FEATURES.customPcb = false`. Changed to render a clean HTTP 200 **"Custom PCB Fabrication — Coming soon"** page with a button linking to the working **PCB Studio** (`/workspace/tools/pcb-viewer`). Confirm if you want this kept or redirected directly to `/workspace/tools/pcb-viewer`.
5. **Removed duplicate button in Concept Studio Chat assumptions box.**
   - Removed `studio-project-make-detailed` ("Make it more detailed") from the Chat panel inside `/workspace/studio/[id]` because it duplicated the new dedicated header **`Enhance with AI`** button (`studio-enhance-btn`). Veto if you want a second trigger inside the Chat panel.
6. **Guest Concept Studio cap in zero-AI mode.**
   - When `GEMINI_API_KEY` is missing (zero AI cost), `checkPlannerLimit` now allows **60/day** per IP instead of **6/day** so guests don't hit HTTP 429 on deterministic layouts (like ideas #7 `hexapod` and #8 `boat`). When a Gemini key IS configured, the 6/day AI cap remains enforced.
7. **Complete `data-feature-id` rollout across all 513 JSX buttons / 268 links.**
   - `src/features/features.registry.ts` defines **154 entries** across 16 tool groups, and `data-feature-id` is now wired and CI-tested on Concept Studio's drawing toolbar, project header actions, and Ask IU Send/Stop. The remaining legacy buttons across Shop/Community/Admin/Mini tools can be tagged incrementally before/during the Workspace redesign.

---

## Counts Per Class (Before vs After)

*(Source: [FEATURE_INVENTORY.md](./docs/audit/FEATURE_INVENTORY.md), [FEATURE_TRUTH_TABLE.md](./docs/audit/FEATURE_TRUTH_TABLE.md), and Playwright runs)*

| Class | Before (Audited Controls) | After | Key Changes |
|---|---:|---:|---|
| **WORKS** | 25 | 38 | Fixed Enhance, Chat edits, 8-idea guest cap, Ask IU Stop, Shop coming-soon leaks & contrast, Controller fake RX, DXF HEADER, `/pcb` 200, `/community/onboarding` hydration, Command Deck NDJSON stream |
| **CONDITIONAL** | 6 | 1 | Remaining: `nav.global-search` (async index load >600ms in first probe; needs dedicated search timing spec) |
| **DOES_NOTHING** | 5 | 0 | `studio.landing.make-detailed` fixed (and the 4 `drawing` toggle hits were a script selector bug measuring Lucide icons; now verified on real drawing SVG in CI) |
| **DUPLICATE** | 1 | 0 | Separated `Approve & view 3D` and `Enhance with AI`; removed duplicate Chat `Make it more detailed` |
| **UNFINISHED** | 1 | 0 | Added `AbortController` + Stop button to Ask IU |
| **FAKE** | 1 | 0 | Controller no longer echoes `RX (loopback): OK` when Disconnected |
| **ERRORS** | 1 (+2 unit suites, 17 lint errors, `/pcb` 404) | 0 | Fixed `/community/onboarding` hydration, `/pcb` 404, Command Deck NDJSON crash, 2 Vitest `server-only` mocks, 17 ESLint errors |

---

## Concept Studio Button Map & Decisions (Phase 2)

| Control | Test ID / Feature ID | Handler / Output | Decision | Status |
|---|---|---|---|---|
| Back to Studio list | `studio-back-list` | Navigates to `/workspace/studio` | Keep | WORKS |
| Rename (pencil) | `studio-rename-btn` | Opens inline rename input & PATCHes project title | Keep | WORKS |
| Undo | `studio-version-undo` | Steps active version backward (`activeIdx + 1`) | Keep | WORKS (5-step chain CI-tested) |
| Redo | `studio-version-redo` | Steps active version forward (`activeIdx - 1`) | Keep | WORKS (5-step chain CI-tested) |
| Versions | `studio-version-history-toggle` | Toggles version timeline drawer with restore buttons | Keep | WORKS |
| Share | `studio-share-community` | Posts summary & parts list to `/api/community/posts` | **Fixed** — show whenever project has parts (not gated on unused `builtCode`) | WORKS |
| Delete | `studio-delete-btn` | Deletes project via `DELETE /api/studio/projects/[id]` | **Fixed** — replaced native `window.confirm` with in-page modal | WORKS |
| **Rebuild 3D** | `studio-rebuild-direct-btn` / `studio.header.rebuild-3d` | Re-runs deterministic 3D assembly from current spec, switches to 3D without altering approval | **Differentiated** with explicit tooltip | WORKS |
| **Enhance with AI** | `studio-enhance-btn` / `studio.header.enhance-ai` | Runs Designer + Critic (`enhanceDesignSpec` / AI when key set), validates, **saves NEW version** with plain summary (or honest `"No further improvements found"`). Undo restores previous version | **Split out & Fixed** (was sharing button with Approve and calling `/build`) | WORKS |
| **Approve & view 3D** | `studio-approve-btn` / `studio.header.approve` | Locks current version as `approvedVersion` (shows `Approved` badge & disables once locked) and switches to 3D view | **Split out** with distinct job & tooltip | WORKS |
| Make it more detailed (Chat panel) | `studio-project-make-detailed` | Identical to `Enhance with AI` | **Merged / Removed** (single header `Enhance with AI` button) | MERGED |
| 2D Drawing / Interactive 3D tabs | `studio-mode-drawing`, `studio-mode-3d` | Switches center viewport & syncs `?view=2d\|3d` | Keep | WORKS |
| Parts / Tree / Params tabs | `studio-left-tab-*` | Switches left panel views | Keep | WORKS |
| Drawing A3/A4 & Scale | `studio-drawing-sheet-size`, `studio-drawing-scale` | Re-projects sheet & updates footer label | Keep + tagged `data-feature-id` | WORKS |
| Drawing Dims/Hidden/Centre/Balloons | `studio-drawing-toggle-*` | Toggles SVG layers | Keep + tagged `data-feature-id`; verified real SVG length changes | WORKS |
| Drawing Zoom In / Out / Reset | `studio-drawing-zoom-in/out`, `studio-drawing-reset` | Updates zoom % & resets pan | Keep + tagged `data-feature-id` (fixed `studio.drawing.zoom-in` typo) | WORKS |
| Drawing SVG / DXF / PDF | `studio-drawing-export-*` | Downloads files | **Improved PDF** — JPEG 0.92 + `onerror` toast (cut from 11.8 MB to <3 MB) | WORKS |
| Chat tab Send | `studio-chat-send` | Applies natural-language edit (AI when key set, deterministic engine otherwise) as a **new version** with diff summary; declines impossible requests honestly | **Fixed** — all 5 test edits pass CI | WORKS |
| 3D Viewer controls | `studio-3d-*` | Presets, Persp/Ortho, display modes, Labels, Measure, Explode, Section, GLB/STL/OBJ exports, Help | Keep | Audited statically + unit-tested (WebGL interactive clicks need signed-in session) |

### Concept Studio 8-Idea Live Diversity Check (After Fix)

All 8 returned **HTTP 200** with **8/8 unique fingerprints** and **0 old generic 180×120×45 boxes** (provenance rung = `archetype` because `GEMINI_API_KEY` is empty locally):

| Idea | Variant | Parts | Shapes | Fingerprint |
|---|---|---:|---:|---|
| drone | `true_x_quad` | 12 | 6 | `7cb703d45acb` |
| RC car | `rc_classic` | 8 | 4 | `e13200bf4771` |
| Batmobile styled RC car | `dark_hero_gt` | 8 | 8 | `253e9d728913` |
| aeroplane | `aircraft_prop` | 6 | 7 | `dcd6e44b74c0` |
| bionic hand | `bionic_hand` | 7 | 23 | `27b8bb99e703` |
| robot arm | `arm_4dof` | 8 | 3 | `20cc688b5f39` |
| hexapod | `hexapod_basic` | 23 | 0 | `2c8a7181df67` |
| boat | `airboat` | 5 | 5 | `4ea24fa02408` |

---

## Everything Hidden, Marked "Coming soon", Merged, or Removed (For Veto)

- **Marked "Coming soon" (not deleted):**
  - `/pcb` route (when `FEATURES.customPcb === false`) → honest Coming soon page linking to PCB Studio.
  - Community Phase 2/3 pages (`/community/groups`, `/community/messages`, `/community/challenges`, `/community/demos`) → already honestly marked Phase 2/3.
- **Hidden in Shop `coming_soon` mode:**
  - `/kits` Budget dropdown (`Under ₹1,000 / ₹2,500 / ₹5,000`).
  - `/products/[slug]` JSON-LD `offers` (`price` and `availability`).
  - `ProductExtrasWidget` Delivery Estimate pincode box and Price-drop alert button (Bulk / Class button relabeled to "Bulk / Class Inquiry" with zero prices).
  - INR prices in Ask IU's `buildProjectBrief` prompt when shop is not live.
- **Merged / Removed:**
  - Removed duplicate `studio-project-make-detailed` button inside the Concept Studio project Chat assumptions box (use header `Enhance with AI` button instead).
- **No whole feature was deleted.**

---

## Quality Gates Verified (Final)

- **ESLint (`npm run lint -- --quiet`):** PASS (`EXIT 0`, 0 errors, 0 warnings — down from 17 errors).
- **Typecheck (`npm run typecheck`):** PASS (`EXIT 0`).
- **Unit tests (`npm test`):** PASS (**55/55 suites, 344/344 tests** — up from 52/54).
  - Includes new CI guard [studio-enhance-chat-audit.test.ts](./tests/unit/studio-enhance-chat-audit.test.ts) (8-idea diversity, Enhance changes + "No further improvements found", all 5 Chat edits + honest decline, 5-step undo/redo chain).
- **Production build (`npm run build`):** PASS (`EXIT 0`, including `scripts/check-contrast.mjs`).
- **Playwright CI guard ([no-dead-buttons.spec.ts](./tests/e2e/no-dead-buttons.spec.ts)):** PASS (**5/5 tests, 10.0s, `EXIT 0`**) against live `http://localhost:3000`.

---

## Items Still Not Fixed / Not Verified & Why

1. **Live Gemini AI calls** — blocked by empty `GEMINI_API_KEY` in `.env.local`.
2. **Signed-in / Admin Firestore write paths** — skipped to avoid touching real Firebase data (no local emulator configured in `firebase.json`).
3. **`nav.global-search` timing** — dropdown returned 0 links at 600ms before search index finished loading; add a dedicated search-index wait test before changing code.
4. **Full `data-feature-id` coverage on all 513 JSX buttons / 268 links** — completed for Concept Studio drawing toolbar & header plus Ask IU Send/Stop; remaining legacy buttons left for the Workspace redesign pass.

---

## Saved Proof & Artifacts

- Feature inventory: [FEATURE_INVENTORY.md](./docs/audit/FEATURE_INVENTORY.md) · [FEATURE_INVENTORY.json](./docs/audit/FEATURE_INVENTORY.json)
- Truth table: [FEATURE_TRUTH_TABLE.md](./docs/audit/FEATURE_TRUTH_TABLE.md) · [FEATURE_TRUTH_TABLE.json](./docs/audit/FEATURE_TRUTH_TABLE.json)
- Workspace redesign starting inventory: [WORKSPACE_FEATURE_INVENTORY.md](./docs/audit/WORKSPACE_FEATURE_INVENTORY.md)
- Screenshots:
  - [01-home-dark.png](./docs/audit/screenshots/01-home-dark.png)
  - [03-ask-iu.png](./docs/audit/screenshots/03-ask-iu.png)
  - [04-product-coming-soon.png](./docs/audit/screenshots/04-product-coming-soon.png) (before — unreadable black-on-black buttons)
  - [04-product-coming-soon-after.png](./docs/audit/screenshots/04-product-coming-soon-after.png) (after — crisp white text, no Delivery/Price-drop leak)
  - [05-circuit-sim.png](./docs/audit/screenshots/05-circuit-sim.png)
  - [06-pcb-studio.png](./docs/audit/screenshots/06-pcb-studio.png)
  - [07-mobile-studio.png](./docs/audit/screenshots/07-mobile-studio.png)
  - [08-studio-drawing-batmobile.png](./docs/audit/screenshots/08-studio-drawing-batmobile.png)
  - [09-pcb-coming-soon.png](./docs/audit/screenshots/09-pcb-coming-soon.png)
