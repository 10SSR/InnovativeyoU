# Full Coverage Audit — Denominator & Progress (`COVERAGE.md`)

**Updated:** 2026-12-28 (Part F Phase 0 baseline)  
**Static scan scope:** 223 `.tsx`/`.jsx` files under `src/app/` and `src/components/`.

## Real Denominator

| Metric | Count | % of 1,100 Controls |
|---|---:|---:|
| Buttons (`<button>`) | 524 | 47.6% |
| Links (`<Link>`, `<a>`) | 270 | 24.5% |
| Inputs (`<input>`) | 200 | 18.2% |
| Selects (`<select>`) | 90 | 8.2% |
| Textareas (`<textarea>`) | 16 | 1.5% |
| **Total interactive elements** | **1,100** | **100.0%** |
| With `data-testid` | 364 | 33.1% |
| With `data-feature-id` | 36 | 3.3% |
| Entries in `src/features/features.registry.ts` | 163 | — |

## Breakdown by Top Folder (Largest First)

| Area | Total Controls | Has `data-testid` | Has `data-feature-id` |
|---|---:|---:|---:|
| `components/workspace` | 246 | 91 | 0 |
| `components/shop` | 160 | 7 | 0 |
| `components/studio` | 111 | 97 | 36 |
| `components/mini` | 84 | 41 | 0 |
| `components/community` | 77 | 25 | 0 |
| `components/pcb` | 77 | 12 | 0 |
| `components/layout` | 69 | 30 | 0 |
| `app/(community)` | 60 | 12 | 0 |
| `components/admin` | 40 | 2 | 0 |
| `components/ai` | 33 | 6 | 0 |
| `components/home` | 30 | 14 | 0 |
| `components/history` | 24 | 22 | 0 |
| `app/(shop)` | 15 | 0 | 0 |
| `components/account` | 13 | 0 | 0 |
| `app/admin` | 11 | 0 | 0 |
| `components/custom` | 10 | 4 | 0 |
| `components/auth` | 7 | 0 | 0 |
| `app/(auth)` | 5 | 0 | 0 |

## Environment Status (Phase 0 Checks)

- **Gemini API key (`GEMINI_API_KEY`):** `EMPTY_OR_MISSING` in `.env.local` (live AI checks cannot run locally without a key; deterministic/mock paths were used).
- **Java JDK (needed for Firebase Emulators):** Not installed (`java` not found on PATH).
- **Firebase CLI (`firebase-tools`):** Not installed (`firebase` not found on PATH or `node_modules`).
- **Live Firebase data protection:** ZERO test writes were made against live Firestore/Auth/Storage.
- **Git commit gate:** Parts A–E are verified locally and awaiting explicit user confirmation to commit before starting Part F emulator & registration edits.
