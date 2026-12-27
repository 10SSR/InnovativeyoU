# STUDIO_REACH_PHASE_0_REPORT

## 1. Evidence & True Cause of `REF-MY6BP57X`

- **Where `REF-MY6BP57X` came from**: It was generated **client-side** inside the bare `catch {}` block of [concept-studio-landing.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/studio/concept-studio-landing.tsx):
  ```ts
  } catch {
    const ref = `REF-${Date.now().toString(36).toUpperCase()}`;
    setError("Could not reach the Studio service right now. Check your connection and retry.");
    setErrorRefId(ref);
  }
  ```
  Because it was created in the browser `catch {}`, there is **no server trace** stored under `REF-MY6BP57X`. Every error shown to users must instead carry a server-stored trace under its real `referenceId`.
- **Every condition that fell into `"Could not reach the Studio service"`**:
  1. Client-side 45s `AbortController` timeout (`AbortError`).
  2. Non-JSON HTTP 500/502/503/504 response where `await res.json()` threw `SyntaxError`.
  3. True network/offline failure (`TypeError: Failed to fetch`).
  4. Any other runtime error inside the `try` block.
- **Measured live reproduction on `http://localhost:3000`**:
  - `GET /workspace/studio` → **HTTP 200** (91,753 bytes, <1s).
  - `POST /api/studio/plan` with `{"idea":"DRONE"}` → **hung past 10s–30s with no response** (timed out client-side).
  - **Why it hung**: Sequential Firestore calls inside the request path — [auth.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/security/auth.ts) (`profileRef.get()`), [limits.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/limits.ts) (`studioConfig/limits.get()`, `studioUsage.where().get()`), [rate-limit.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/security/rate-limit.ts) (`runTransaction`), [catalogue-lookup.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/catalogue-lookup.ts) (`products.where().get()`), and [planner-traces.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/lib/studio/planner-traces.ts) — have **no short timeout**. When Firestore quota is exhausted (`8 RESOURCE_EXHAUSTED: Quota exceeded.`), Firebase Admin retries each call with exponential backoff, stalling the request past the client timeout.

## 2. True Cause of "signed out" Text When Header Shows Signed In

- The app **Header** ([header.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/layout/header.tsx) / [use-auth.ts](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/hooks/use-auth.ts)) reads **Firebase Client Auth** (`onAuthStateChanged`).
- The **Studio page** ([page.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/workspace/studio/page.tsx)) relied **exclusively** on SSR `getCurrentUserAndProfile()`, which requires both a valid `__session` cookie and a Firestore `profiles/{uid}` read.
- When `__session` is absent/expired or Firestore throws `RESOURCE_EXHAUSTED`, `getCurrentUserAndProfile()` silently returns `{ user: null, profile: null }`, so `ConceptStudioLanding` renders *"You can plan and inspect the drawing signed out. Sign in to save and build 3D models."* while the Header shows the user signed in.
- `ConceptStudioLanding` did **not** use `useAuth()`, did **not** wait for auth hydration, and did **not** send `Authorization: Bearer <idToken>` on Studio API requests.

## 3. Gate Status
Root causes proven from source code and live requests. Proceeding directly to **Phase 1: Fix auth state, tokens, and Firestore timeout protection**.
