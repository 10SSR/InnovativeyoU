# Part F Checkpoint — Phase 0 Status

**Stopped cleanly at:** Part F — Phase 0 (after static control denominator scan and environment checks).

## Completed in this session
- **Parts A–E fully finished & verified:**
  - `docs/studio-fix/PART_A_FINDINGS.md` + `docs/studio-fix/before/`
  - Studio header & navigation cleanup (removed `Approve & view 3D`, `Rebuild 3D`, `Back to 2D`, merged duplicate desktop/mobile view tabs, gated provenance badge to dev/admin)
  - New real `tank` family (`tank_mbt`, `tank_ww2`, `tank_light_recon`, `tank_destroyer`) + family-scoped `EXTRAS_CATALOG` + `Enhance with AI` focus dialog + post-AI validator + fixed non-stacking base-anchor metrics
  - Rebuilt per-family exploded view plans (`drone`, `car`, `tank`, `aircraft`, `hexapod`, `robot_arm`, `hand`, `generic`) with assembly-scaled gaps, mandatory floor rule (`minY >= 4 mm`), outward-biased label layout, and 2-round visual screenshot self-review (`docs/studio-fix/EXPLODE_REVIEW.md`)
  - `STUDIO_FIX_FINAL_REPORT.md`
  - Quality gates: `tsc --noEmit` PASS (0), `eslint --quiet` PASS (0), `npm test` PASS (57/57 files, 378/378 tests)
- **Part F Phase 0 baseline:**
  - `docs/audit/COVERAGE.md` written with exact denominator (`1,100` controls across `223` files: `364` with `data-testid`, `36` with `data-feature-id`, `163` registry entries).

## Blockers preventing Part F Phases 0–5 right now
1. **Commit gate:** Part F specifies committing Parts A–E first; workspace rule `GEMINI.md` requires explicit user confirmation before `git commit`.
2. **Firebase Emulator prerequisites missing:** Neither `java` (JDK 11+) nor `firebase-tools` is installed locally, so safe emulator write tests and rules tests cannot run yet without installing them.
3. **`GEMINI_API_KEY` empty/missing** in `.env.local` — live AI checks in Phase 2 require a key (otherwise mock-tested only).

## Exact resume steps once unblocked
1. Review & confirm `git commit` for Parts A–E changes.
2. Install JDK 17+ (`winget install EclipseAdoptium.Temurin.17.JDK`) and `npm install -D firebase-tools` (free, local), then configure `emulators` in `firebase.json` + `USE_FIREBASE_EMULATOR=1` switch + seeded users.
3. Optionally set `GEMINI_API_KEY` in `.env.local` for live AI checks.
4. Resume Part F at Phase 1 (register remaining 1,064 controls with `data-feature-id`, starting with Sign-in/Account, Ask IU, Guides/PDF, Concept Studio, Circuit Simulator, PCB Studio, Print Prep, Community, Shop, History, Profile, Admin).
