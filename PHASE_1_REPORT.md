# PHASE 1 REPORT — InnovativeyoU Community ("Innovators")

Status: **Phase 1 Complete — Stopped for review before Phase 2**

## 1. What Shipped

### Shell & Navigation Integration
- Added `src/app/(community)/community/layout.tsx` and `community.css` reusing existing CSS variables (`--bg`, `--surface`, `--surface-2`, `--border`, `--text`, `--muted`, `--primary`, `--accent`, `--ai`, `--success`, `--warning`, `--danger`) with zero hardcoded hex colours and full light / true-black dark mode support.
- Desktop (`>= 768px`): left sidebar collapsing to icons at tablet width (`768px–1023px`) with Home, Search, Explore, Demos, Messages, Notifications, Create, Q&A, Groups, Challenges, Profile, More.
- Mobile (`< 768px`): top bar with logo + Notifications + Messages icons, and 5-item bottom tab bar (Home, Explore, larger centre Create `+`, Demos, Profile).
- Enabled `FEATURES.community = true` in `src/lib/flags.ts`, added direct **Community** link in `src/components/layout/topbar.tsx`, and added honest **Join the community** card (`src/components/home/community-join-card.tsx`) on `src/app/page.tsx` with zero fake stats.
- Reused existing logo files (`/images/logo.light.svg`, `/images/logo.dark.svg`) without editing, recolouring, or cropping.
- Added honest Phase 2/3 placeholder routes for `/community/demos`, `/community/messages`, `/community/groups`, `/community/challenges` so navigation links never 404.

### Data Model, Rules & Indexes
- Added TypeScript definitions in `src/types/community.ts` and constants in `src/lib/community/constants.ts` (including `NEXT_PUBLIC_DEMO_DATA=true` gate helper, off in production).
- Updated `firestore.rules` with rules for `users/{uid}` (protecting server-only fields `verifiedBuyer`, `badges`, `followersCount`, `followingCount`, `postsCount`, `isSuspended`, `status`, `isMinor`), `usernames`, `follows`, `posts` (+ `likes`, `comments`), `saves`, `collections`, `stories`, `questions` (+ `answers`), `groups` (+ `members`), `challenges` (+ `entries`), `conversations` (+ `messages`), `notifications`, `reports`, `blocks`, `mutes`, `restricts`.
- Updated `storage.rules` for `community/{userId}/**` (images <= 8 MB, videos <= 50 MB).
- Updated `firestore.indexes.json` with composite indexes for `posts`, `follows`, `questions`, and `reports`.

### Safety & Anti-Abuse (Shipped in Phase 1)
- `src/lib/community/safety.ts`:
  - Username format + reserved-name validation.
  - Age gate computing `isMinor` boolean only (date of birth is never stored or displayed). Under-18 accounts default to `isPrivate: true` and are excluded from stranger suggestions and broad search.
  - Server-side per-hour and per-day rate limits (`posts`, `comments`, `follows`, `dms`, `reports`, `questions`, `answers`, `ask_iu`, plus per-IP-hash `onboarding_ip`) returning friendly `429` messages.
  - Basic spam filter (repeated identical text, >3 URLs, configurable banned-word list via `COMMUNITY_BANNED_WORDS`) that flags items to the moderation queue instead of silently deleting.
  - `scanUpload()` pluggable safety hook enforcing file type & size limits (clearly marked `basic_validation_only` — does not pretend automated image moderation exists).
  - Pure-Node server-side EXIF/metadata stripping (`stripImageExif`) for JPEG and PNG uploads.
  - Personal contact info check (`hasPersonalContactInfo`) preventing email/phone numbers in bios.
- One-tap Report modal (`src/components/community/report-modal.tsx`) on posts, comments, profiles, questions, and answers.
- Block, Mute, and Restrict API (`POST /api/community/safety`).
- Admin moderation queue at `/admin/community/reports` (server-guarded by `requireAdminUser()`) with Hide, Remove, Warn user, Suspend user, and Dismiss actions plus audit logging.

### Core Features
- **Onboarding & Edit Profile** (`/community/onboarding`): live username availability check, atomic username reservation transaction, display name, photo upload, bio, link, multi-select interest tags, age gate, private account toggle, hide like counts toggle.
- **Profiles** (`/community/profile/[username]`): real counts only, Verified Buyer badge (synced server-side from paid `orders`), Follow/Requested/Following, mutual "Friends" badge, private account follow requests inbox, Block/Mute/Report menu, tabs (Posts, Projects, Saved for owner only).
- **Home Feed, Explore, Search, Post Detail**:
  - Post card with header, `...` menu (Report, Mute, Unfollow, Copy link), crop-free carousel with dots, double-tap to like with subtle motion (respecting `prefers-reduced-motion`), optimistic like/save with rollback, share (Web Share API + copy link), expandable caption, tags, timestamp.
  - **Project posts with "Parts used"**: searches real product catalogue; live price and stock status pulled from `products` at read time (never stored on the post); **Add to cart** / **Add all to cart** wired to existing `useCartStore`; missing products display "No longer available".
  - Single post view (`/community/post/[postId]`) with comments and one-level-deep replies.
- **Q&A Board** (`/community/qa` & `/community/qa/[qid]`): ask questions, filter Open/Solved, answer, upvote, author can mark accepted ("Solved"), and **"Ask IU for a draft answer"** button calling Gemini server-side and displaying in a distinct card labelled **"AI draft from IU. Check before you trust it."** (logged-in only, rate-limited, never auto-posted as an Innovator's answer).
- **Notifications** (`/community/notifications`): unread badge in sidebar, mark all read.
- **Zero Fake Data**: all empty states are honest ("No posts yet. Be the first.", etc.), and the Suggested Innovators rail hides itself when empty.

## 2. What Is Not Done Yet / Deferred to Phase 2–3
- **Phase 2**: 24 h Stories viewer/creation, Realtime DMs & Message Requests folder, Group Chats, Topic/College Groups, Challenges & voting, Build Logs threads, Profile Highlights, Saved Collections folders, Badges/Levels engine.
- **Phase 3**: Vertical short-video Demos feed, Share to Community from Workspace/PDF guides, Mentors, Events/RSVP, Teammate finder filters, Admin community analytics dashboard, Ranking v1 toggle, Performance pass.
- **Firebase Emulator Rules Tests**: not run in this environment because Java/Firebase emulator suite is not started. Rules are written and saved in `firestore.rules` and `storage.rules`.
- **Authenticated E2E Flows**: Playwright smoke tests verify shell, responsive tab bar, empty states, create modal trigger, and admin redirect. Full signed-in end-to-end flows (onboarding duplicate rejection, follow/request, project post -> add to cart, Q&A Ask IU draft, report -> admin queue, block isolation, 429 rate limit) require Firebase Auth emulator / test account credentials.

## 3. Known Issues / Notes
- `hideLikeCounts` preference is stored on the user profile and editable in `/community/onboarding`, and can be wired to globally suppress like counts across feed cards in a quick follow-up.
- In `src/lib/community/safety.ts`, `scanUpload()` uses `basic_validation_only` until an external moderation provider is configured.
- All community image previews are intentionally crop-free (`object-contain`).

## 4. Cost Notes (Firestore & Storage)
- **Home/Explore Feed**: 1 query for up to `limit * 3` live public posts + batched `getAll()` for author summaries, likes, saves, and SKU lookup for project posts.
- **Parts used**: resolved via chunked `where("sku", "in", ...)` (max 30 SKUs/query) so catalogue price/stock are never stale.
- **Storage**: images capped at 8 MB (EXIF stripped server-side before upload); videos capped at 50 MB / 60 s.
- **Gemini (Ask IU)**: logged-in only, rate-limited to 10/hour and 25/day per user, cached on `questions/{qid}.iuAnswerDraft`.

## 5. Verification Results
- `npx tsc --noEmit`: **PASS (0 errors)**
- `npx vitest run tests/unit/community-safety.test.ts`: **PASS (6/6 tests)**
- `npx eslint` (community files): **PASS (0 errors)**
- `npm run build` (including `check-contrast.mjs`): **PASS (29/29 contrast checks, 129/129 routes generated)**
- `tests/e2e/community-phase1.spec.ts`: written and ready to run against `http://localhost:3000` (not executed against a running server in this session).

## 6. Decisions Needed Before Phase 2
1. Should `NEXT_PUBLIC_DEMO_DATA` stay permanently off in staging, or do you want a separate demo seed script for local dev?
2. Which image moderation provider (if any) do you want plugged into `scanUpload()` before public launch?
3. For DMs in Phase 2, should non-follower message requests be enabled globally from day one with the no-media/no-links rule, or limited to mutual followers initially?
