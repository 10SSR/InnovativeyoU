# MOBILE GLOW-UP REPORT — Community ("Innovators")

Status: **Step 0 & Step 1 Complete — Stopped for review before Step 2**

## Step 0: Diagnose & Fix "Could not load posts"

### Root Cause (in plain words)
`GET /api/community/posts?feed=explore&limit=12` was returning **HTTP 500** because the new Firestore composite index `(status ASC, visibility ASC, createdAt DESC)` defined in `firestore.indexes.json` has **not yet been deployed** to the live Firebase project. Firestore rejected the compound query with `FAILED_PRECONDITION (code 9: The query requires an index)`, so the UI honestly displayed `"Could not load posts right now."` even though there were simply 0 posts.

### Fix
- **`src/app/api/community/posts/route.ts`:** keeps the indexed query as the primary fast path, catches `FAILED_PRECONDITION` / missing-index errors, and cleanly falls back to a single-field `where("status", "==", "live")` query filtered & sorted in memory (adding response header `x-community-query: fallback-unindexed`). Verified live: API now returns **HTTP 200** `{"posts":[],"nextCursor":null,"followingCount":0}`.
- **`src/app/api/community/questions/route.ts`:** applied the same missing-index safeguard so Q&A never shows a false error either.
- **`src/components/community/feed-client.tsx`:** clearly separates **loading** (skeleton), **empty** (`"No posts yet. Be the first."`), and **error** (short human message from the API with Retry button, never stack traces).

## Step 1: Visual Foundation (Colour, Depth, Type, Radius)

### What Shipped
Scoped tokens in [community.css](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/app/(community)/community/community.css) (zero hardcoded colours in components, desktop shell untouched):
- **Light mode:** warm neutral background `#F6F6F4` (replaced dull blue-grey), pure white cards (`--comm-surface: #FFFFFF`), soft secondary surface `#EFEFEC`, low-contrast hairlines `rgba(17,17,17,0.08)`, near-black ink `#111111`, secondary ink `#595959`.
- **Dark mode:** true black `#000000`, layered surfaces `#0E0E0E` / `#171717`, neutral hairlines `#222222` (no blue/cyan tint), no shadows.
- **Accent:** refined gold gradient (`#F2C94C` → `#D49B2A`) with dark ink (`#1A1405`) for high contrast on primary buttons/active states; restrained blue (`#2563EB` light / `#60A5FA` dark) reserved for links and unread dots.
- **Depth (light mode only):** soft layered shadows (`0 1px 2px` + `0 8px 24px` at low opacity).
- **Radius scale:** `--r-xs: 10px`, `--r-sm: 14px`, `--r-md: 20px`, `--r-lg: 28px`, `--r-xl: 32px`, `--r-full: 999px` (with `@supports (corner-shape: squircle)` progressive enhancement). Cards `--r-md`, pills/buttons/inputs `--r-full`, textareas `--r-md`.
- **Type & spacing scales:** 12 / 14 / 16 / 20 / 28 px; 4 / 8 / 12 / 16 / 24 / 32 px; caption line-height `1.45`.
- **Press feedback:** subtle scale `0.97` (90 ms), disabled under `prefers-reduced-motion`.

### Verification Results
- Live API check `GET /api/community/posts?feed=explore&limit=12`: **HTTP 200** (`x-community-query: fallback-unindexed`, `posts: []`)
- `npx eslint`: **PASS (0 errors)**
- `npx tsc --noEmit`: **PASS (0 errors)**
- `npx playwright test tests/e2e/community-glowup-step0-1.spec.ts`: **PASS (9/9 tests, 26.6s)**
  - Empty state shown (not error) on 200 empty response.
  - Error state with Retry shown (no stack traces) on 503 failure.
  - Loading skeleton shown before feed resolves.
  - Foundation tokens verified at 360, 390, and 430 px (light & dark) with zero horizontal scroll.

### Screenshots (360, 390, and 430 px — light & dark)
- `test-results/mobile-glowup-step0-1/home-360-light.png` & `home-360-dark.png`
- `test-results/mobile-glowup-step0-1/home-390-light.png` & `home-390-dark.png`
- `test-results/mobile-glowup-step0-1/home-430-light.png` & `home-430-dark.png`

### What Is Not Done Yet
- **Step 2:** Floating pill bottom bar (with gold Create `+` button, active capsule), frosted 56 px hide-on-scroll top bar, Next.js dev indicator moved/disabled so it doesn't cover Home tab.
- **Step 3:** Swipe right on Home → Messages (DMs shell), swipe left to return, Explore chip swiping.
- **Step 4:** Feed filter chips, Welcome card with step checklist, friendly empty feed illustration & 3 action buttons, post card polish & like burst.
- **Step 5:** Upgraded 2-column App Switcher tiles, Create sheet polish, Pull-to-refresh, Scroll restore, Image viewer.
- **Step 6:** Full WCAG AA contrast report, Lighthouse mobile scores, final QA.
- **Firestore indexes:** Deploy `firestore.indexes.json` (`firebase deploy --only firestore:indexes`) so the feed switches from fallback mode to the fast indexed query.
