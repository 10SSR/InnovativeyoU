# InnovativeyoU — Repository Audit (`Phase 0`)

**Date:** 2026-12-17  
**Baseline:** Next.js 16.4.6 App Router + TypeScript, Firebase (Auth, Firestore, Storage, Admin SDK), `@google/genai` (server-side), Razorpay, Resend, Vitest (56 unit tests passing), Playwright (9 E2E tests passing), `next build` green.

---

## 1. What Exists & Works Today

1. **Foundation & Shell (Phase 1)**
   - `src/app/iyu-ui.css` imported in `src/app/layout.tsx` with `Plus_Jakarta_Sans` and `Inter` via `next/font/google`.
   - `SiteHeader` (`src/components/layout/header.tsx`), `Hero`, `CategoryStrip`, `FeatureCards`, `TrustBar`, `SvgSprite`, and `SignInModal` (`src/components/auth/signin-modal.tsx`) wired per `home.reference.html` and `UI_WIRING_GUIDE.md`.
   - Routes `/`, `/shop`, `/shop/[slug]`, `/categories`, `/categories/[slug]`, `/kits`, `/kits/[slug]`, `/kits/build`, `/products/[slug]`, `/ai`, `/assistant`, `/compatibility`, `/search`, `/cart`, `/checkout`, `/workspace`, `/workspace/[id]`, `/about`, `/contact`, `/faq`, `/blog`, `/legal/*`, `/account`, `/account/orders`, `/account/wishlist`, `/wishlist`, `/admin`, `/sign-in`, `/sign-up`, `/forgot-password`, `/reset-password` exist.
   - **Gaps:** `src/lib/flags.ts` does not exist; `scripts/check-bluff.ts` and `scripts/check-links.ts` do not exist; `Footer` links to `/categories` and `/assistant` instead of `/shop` and `/ai` (or feature-flag-gated links); `/shipping-returns` route doesn't exist as a combined path (exists as `/legal/shipping` and `/legal/returns`).

2. **Auth & 2-Step Verification (Phase 2)**
   - Email+password and Google sign-in work via Firebase Auth + `/api/auth/session` + `SignInModal`.
   - Password reset (`/forgot-password`, `/reset-password`) and sign-up (`/sign-up`) exist.
   - **Gaps:** Email verification enforcement before posting/listing/checkout is not enforced; optional/enforced TOTP 2-step verification (Firebase Auth MFA) is not built; rate limiting on auth attempts is minimal.

3. **Smart Search (Phase 3)**
   - Typo-tolerant search engine (`src/lib/search/engine.ts`, `typo.ts`, `index-builder.ts`) with `/api/search/index` and `/api/search` (kits first, then components).
   - **Gaps:** Prefix match on **1 character** (currently `header.tsx` requires 2 chars); `header.tsx` search panel doesn't show availability badge, kit option count, or "Notify me" button; recent searches / recently viewed in empty search panel with individual remove + Clear all + privacy toggle + Firestore sync is partial (`recent.ts` is localStorage-only, no Firestore sync/privacy toggle); `condition: refurbished` filter & `/refurbished` page do not exist; `events` logging (`view`, `search`, `add_to_cart`, `purchase`) does not exist.

4. **Catalogue, Kits, Product & Checkout (Phase 4)**
   - `data/products.seed.json` and `scripts/seed-products.ts` / `seed-firebase.mjs` / `seed-kits.mjs` exist.
   - Kit system (`kits/[slug]`, `/kits/build`, `src/lib/kits/recompute.ts`, `compat/engine.ts`) computes price, availability, and compatibility.
   - Cart (`src/stores/cart-store.ts`, `/api/cart`), checkout (`/checkout`, `/api/checkout/create-order`, `/api/checkout/verify`), and GST invoice generation (`src/lib/payments/invoice.ts`) exist.
   - **Gaps:** Domain sections (`Mechanical`, `Electrical`, `Electronics`, `Software`, `3D`, `PCB`) driven by `categories.domain` are not built; `categories` type lacks `domain` field; `products/{sku}` lacks `condition` (`new` | `refurbished`); `component_specs/{sku}` and `alternatives/{sku}` collections and admin verification tools are not formalized.

5. **IU AI Assistant (Phase 5)**
   - `/api/ai/chat`, `/api/ai/conversations`, `AssistantPanel`, `limits.config.ts` (5 free guest messages, burst limit, daily safety cap), `system-prompt.ts`, and `tools.ts` exist.
   - **Gaps:**
     - Full-screen workspace toggle (`requestFullscreen` + Esc) is missing.
     - Explicit modes (`Ask`, `Step-by-step guide`, `Brainstorm`, `Alternatives`, `Modify my project`, `3D print design`, `Website help`) with mode-specific system prompts and UI forms are missing.
     - Structured JSON guide book rendering (zod-validated, SVG pinout/wiring diagrams from `component_specs`, "not verified — check datasheet" fallback, "verify before building" banner, "Save to my workspace") is missing.
     - `alternatives/{sku}` comparison table, `site_knowledge` collection for Website help, `safety_notes` vetted attachment, parametric 3D print OpenSCAD + Three.js preview, and one-click diff-style "Modify my project" are missing.

6. **Project Workspace (Phase 6)**
   - `/workspace` and `/workspace/[id]` exist with projects, items, notes, files APIs.
   - **Gaps:** Progress level computation (`checked steps / total steps`, `BOM acquired / total`), earned-only `badges/{id}`, Workshop "Create alternative" (custom non-store part), real "Connect apps" (CSV/PDF BOM export, Markdown steps export, `.ics` calendar reminders, encrypted GitHub Gist export), and "My Story" public/private user profile page are missing.

7. **Custom 3D Prints & Custom PCB (Phase 7)**
   - **Missing:** `/print`, `/pcb`, `print_requests`, `pcb_requests`, `config/print_pricing`, and admin queues do not exist.

8. **Community (Phase 8)**
   - **Missing:** `/community`, `community_posts`, `community_comments`, `community_reports`, spaces (`Show & Tell`, `Help`, `Ideas`, `Project Build Logs`), moderation queue, and one-click workspace build log sharing do not exist.

9. **Marketplace & Refurbished (Phase 9)**
   - **Missing:** `/marketplace`, `/refurbished`, `listings/{id}`, seller KYC/MFA+email-verified gate, admin listing approval, and prohibited items list do not exist.

10. **Recommendations, Trending, Progress (Phase 10)**
    - **Missing:** `events/{id}` collection, 7-day computed trending, co-occurrence/history-based recommendations, and "Best among the options" ranked comparison view do not exist.

11. **Admin (Phase 11)**
    - `/admin` exists with products, kits, compliance, and search health panels.
    - **Gaps:** `audit_log` collection & logging on every admin write, `component_specs` verification editor, `site_knowledge` editor, feature flags viewer, `print_requests` / `pcb_requests` queues, community moderation, and `listings` approval queues are missing.

12. **Quality Gates & Deliverables (Phase 12)**
    - `docs/STATUS.md`, `docs/BUTTONS.md`, `docs/DEVIATIONS.md`, App Check setup, Firestore rules emulator tests, and comprehensive Playwright feature tests are missing.

---

## 2. Feature Matrix Summary

| Phase | Area | Status | Notes |
|---|---|---|---|
| 1 | Foundation, shell, honesty tooling | **Partial** | Home + header wired; missing `lib/flags.ts`, `check-bluff.ts`, `check-links.ts`, env-gated contact/legal details |
| 2 | Auth, friction, 2-step verification | **Partial** | Email/Google auth + modal work; missing TOTP MFA, email verification gates, auth rate limiting |
| 3 | Smart search, history, filters, refurbished | **Partial** | Typo ladder works; missing 1-char prefix, empty-state recents+clear+privacy, refurbished filter, `events` logging |
| 4 | Catalogue, kits, domain sections, checkout | **Partial** | Kits, cart, Razorpay, GST invoice exist; missing domain sections, `condition`, `component_specs`, `alternatives` |
| 5 | IU AI assistant | **Partial** | Streaming chat + guest 5-limit + history exist; missing modes, fullscreen, structured guides/SVG, 3D OpenSCAD, `site_knowledge` |
| 6 | Project workspace | **Partial** | Basic workspace CRUD exists; missing progress %, badges, custom alternatives, Connect apps, My Story |
| 7 | Custom 3D prints & PCB | **Missing** | Needs `/print`, `/pcb`, queues, `config/print_pricing`, feature flags |
| 8 | Community | **Missing** | Needs `/community`, spaces, moderation, verified-email gate |
| 9 | Marketplace & Refurbished | **Missing** | Needs `/marketplace`, `/refurbished`, `listings`, admin approval, flagged off by default |
| 10 | Recommendations & Trending | **Missing** | Needs `events`, 7-day trending, co-occurrence recommendations, comparison ranker |
| 11 | Admin | **Partial** | Basic admin exists; missing `audit_log`, `component_specs`, `site_knowledge`, moderation/queues |
| 12 | Quality gates & docs | **Partial** | Unit + basic E2E pass; missing `BUTTONS.md`, `STATUS.md`, `DEVIATIONS.md`, bluff/link CI, full E2E |

---

## 3. Phase Execution Plan

1. **Phase 1:** Add `src/lib/flags.ts`, update `Footer` & legal/contact pages (env-driven, no invented company details), add `scripts/check-bluff.ts` & `scripts/check-links.ts`, update `docs/STATUS.md`.
2. **Phase 2:** Add TOTP MFA enrolment/settings (`/account/security`), email verification enforcement helpers, auth rate limiting, and document SMS MFA billing note in `docs/DEVIATIONS.md`.
3. **Phase 3:** Upgrade search to 1-char prefix, availability/kit-option/notify-me rows, recent searches & recently viewed with remove/clear/privacy toggle/Firestore sync, `events` logging, and refurbished filter.
4. **Phase 4:** Add `domain` to categories + domain section pages, `condition` + `component_specs` + `alternatives` schemas/rules/indexes.
5. **Phase 5:** Upgrade `/ai` with fullscreen, 7 modes, zod-validated structured guide books + deterministic SVG wiring diagrams, `alternatives` comparison, `site_knowledge` help, vetted `safety_notes`, OpenSCAD/Three.js 3D draft, and project diff modifier.
6. **Phase 6:** Upgrade `/workspace` with computed progress %, earned badges, custom alternatives, real Connect apps (CSV/PDF/Markdown/ICS/Gist), and My Story profile page.
7. **Phase 7:** Build `/print` and `/pcb` quote/request flows + admin queues (behind feature flags).
8. **Phase 8:** Build `/community` (Show & Tell, Help, Ideas, Build Logs) with empty honest state, email-verified posting, reporting, and moderation.
9. **Phase 9:** Build `/refurbished` and `/marketplace` (flagged off by default) with admin approval and `docs/DEVIATIONS.md` payment/KYC note.
10. **Phase 10:** Build `events`-powered 7-day trending, history-based recommendations, and "Best among the options" comparison ranker.
11. **Phase 11:** Expand `/admin` with `audit_log` on all writes, `component_specs` verifier, `site_knowledge` editor, flags viewer, and all queues.
12. **Phase 12:** Complete `docs/BUTTONS.md`, `docs/STATUS.md`, `docs/DEVIATIONS.md`, Firestore rules tests, accessibility/performance/security checks, and full Playwright suite.
