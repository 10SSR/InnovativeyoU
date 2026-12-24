## Step 2: App Switcher sheet (the exit)

Status: **Step 2 Complete — Stopped for review before Step 3**

### What Shipped
- Added [app-switcher-sheet.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/community/app-switcher-sheet.tsx) and mounted it in [community-shell.tsx](file:///c:/Users/SSR/MARK%20INFINITY/InnovativeyoU/src/components/community/community-shell.tsx):
  - Opens when tapping the top-left **Innovators logo** button (`community-m-logo-switcher`).
  - Drag handle with **touch/pointer swipe-down to close**, **tap outside backdrop to close**, **Escape key to close**.
  - **Focus trap** inside the sheet while open and **returns focus to the logo button** (`returnFocusRef`) on close.
  - Title: **InnovativeyoU** with unedited theme logo (`logo.light.svg` / `logo.dark.svg`).
  - Rows (`>= 52px` tall tap targets, exact existing routes):
    - **Community** (`/community`, marked **Current**)
    - **Shop** (`/shop`)
    - **Projects** (`/kits`)
    - **Learn** (`/blog`)
    - **AI Lab** (`/ai`)
    - **Workspace** (`/workspace`)
    - **Cart** (`/cart`, shows live item count from `useCartStore` **only when > 0**)
  - Footer row: **Back to InnovativeyoU home** (`/`).
  - True-black / neutral token surface (`backgroundColor: "var(--surface)"`) with safe-area bottom inset.

### Screenshots (captured at 360, 390, and 430 px — light & dark)
- `test-results/mobile-ui-step2/switcher-360-light.png` & `switcher-360-dark.png`
- `test-results/mobile-ui-step2/switcher-390-light.png` & `switcher-390-dark.png`
- `test-results/mobile-ui-step2/switcher-430-light.png` & `switcher-430-dark.png`

### Verification Results
- `npx eslint`: **PASS (0 errors)**
- `npx tsc --noEmit`: **PASS (0 errors)**
- `npx playwright test tests/e2e/community-mobile-step2.spec.ts`: **PASS (11/11 tests, 19.7s)**
  - Opens cleanly with no overflow at 360, 390, and 430 px (light & dark).
  - Closes on Escape and returns focus to logo button.
  - Closes on outside backdrop tap.
  - Cart count badge hidden when empty, shows `3` when cart has 3 items.
  - Exits to `/` via **Back to InnovativeyoU home**.
  - All row links match exact existing main-app routes.

### What Is Not Done Yet
- **Step 3:** Explore with sticky search + horizontal chip row (`Posts · Q&A · People`).
- **Step 4:** Create bottom sheet (`Post`, `Project`, `Question`, `Looking for teammates`) + full-screen composers + unsaved draft protection.
- **Step 5:** Profile menu (`≡`) sheet with `Back to InnovativeyoU` and all rows.
- **Step 6:** Swipe shortcuts on Home.
- **Step 7:** Pull-to-refresh, scroll restoration, keyboard-open handling, and Lighthouse mobile scores.
