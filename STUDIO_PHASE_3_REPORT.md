# STUDIO_PHASE_3_REPORT.md — Builder, Sandbox, Checker, Reviewer & Repair Loop

## Shipped
- **AST / static validator (`src/lib/studio/ast-validator.ts`)**:
  - Allows only `iyu.*` calls, `Math.*`, literals, simple arithmetic, `const`/`let`, and bounded `for` loops (<= 200 iterations).
  - Rejects `fetch`, `XMLHttpRequest`, `WebSocket`, `eval`, `Function`, dynamic `import`, `require`, `window`, `document`, `globalThis`, `parent`, `top`, `localStorage`, `cookie`, `setTimeout`, unbounded `while`/`do`, arrow functions, template literals, computed `iyu[...]` access, and `__proto__`/`constructor`.
- **Safe `iyu` parser & Three.js scene builder (`src/lib/studio/iyu-executor.ts`)**:
  - Parses validated `iyu.*` calls directly without `eval()` or `new Function()`.
  - Builds recognizable Three.js objects via `factories-3d.ts`, counts triangles & draw calls, tracks base positions/rotations for animations and exploded view, and provides full GPU resource disposal.
- **Checker (`src/lib/studio/checker.ts`)**:
  - Machine-readable JSON report covering all 7 automated checks: no exceptions, build timeout (8s) + frames rendered, spec part coverage (missing/extra parts), finite + 10% tolerance bounds, label count match, triangle/draw-call limits, and required screenshots (`front`, `top`, `iso`).
- **Sandbox srcdoc (`src/lib/studio/sandbox-srcdoc.ts`)**:
  - Enforces `sandbox="allow-scripts"` only (no `allow-same-origin`), strict CSP (`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'`), zero CDN URLs, and per-run random token `postMessage` verification.
- **Builder AI (`src/lib/studio/builder.ts`)** & **Reviewer AI (`src/lib/studio/reviewer.ts`)**:
  - Env-driven `BUILDER_MODEL` and `REVIEWER_MODEL`, 429 retry backoff, real `usageMetadata` token logging.
  - Reviewer runs behind `STUDIO_REVIEWER_ENABLED` flag; only `high` severity issues trigger repair; never rewrites code.
- **Build & Review API routes**:
  - `POST /api/studio/projects/[id]/build` (hard-capped at 2 repair rounds / 3 attempts total).
  - `POST /api/studio/projects/[id]/review`.
- **Unit tests**: `tests/unit/studio-phase3.test.ts` (5/5 passed).

## Measured Results
- `npx vitest run tests/unit/studio-phase1.test.ts tests/unit/studio-phase2.test.ts tests/unit/studio-phase3.test.ts`: **15 passed / 0 failed**.
