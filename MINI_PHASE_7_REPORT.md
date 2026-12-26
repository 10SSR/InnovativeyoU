# MINI_PHASE_7_REPORT.md — Strength Check

## Shipped
- Cantilever beam, simply supported beam, round rod in torsion, and bolt in single shear (`src/lib/mini/strength.ts`, `/workspace/tools/strength-check`).
- 8 typical unverified materials (`verified: false`) with editable 3D-print Z-layer knockdown factor.
- Textbook cantilever test verified (`σ = 60 MPa`, `δ = 0.2 mm`) in `tests/unit/mini-arm-strength.test.ts`.
