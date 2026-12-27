# STUDIO_REACH_PHASE_1_REPORT

## Goal
Align Studio auth state with the app Header (Firebase Client Auth), hydrate neutrally before deciding signed-in/out, attach fresh ID tokens, and prevent Firestore quota stalls from hanging requests or signing users out.

## Changes Made
1. **[auth-helper.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/auth-helper.ts)**:
   - Reads `Authorization: Bearer <idToken>` first, then `__session` cookie.
   - Verifies with Firebase Admin SDK under a short timeout (`3500 ms`).
   - Treats the `profiles/{uid}` Firestore read as best-effort (`2000 ms` timeout) so Firestore quota exhaustion never signs out a validly authenticated user.
   - Returns specific `authError` (`expired_token` / `revoked_token` / `invalid_token`) when a bearer token fails verification.
2. **[concept-studio-landing.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/concept-studio-landing.tsx)**:
   - Uses `useAuth()` (same Firebase Client Auth source as the app Header).
   - Shows a neutral loading skeleton (`data-testid="studio-auth-skeleton"`) while `authLoading` is true instead of flashing `"signed out"`.
   - Attaches fresh ID tokens via `studioFetch` and refreshes once on HTTP 401.
3. **Short Firestore timeouts** to stop 30–60s hangs when quota is exhausted:
   - [rate-limit.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/security/rate-limit.ts) (`2000 ms`)
   - [limits.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/limits.ts) (`2000 ms`)
   - [catalogue-lookup.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/catalogue-lookup.ts) (`2000 ms`)
   - [planner-traces.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner-traces.ts) (`2000 ms` write, `2500 ms` read)
   - [storage.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/storage.ts) (`1500 ms` write)

## Gate Status
- ESLint: **PASS** (0 errors, 0 warnings)
- Unit tests: **PASS** (58/58 across 9 Studio test files)
