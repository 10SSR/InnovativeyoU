# Claude UI & Full-Stack Wiring Guide — InnovativeyoU

Use this guide together with `docs/ui-glass-theme.css` to build the frosted-glass light UI so **every button, link, search input, badge, and counter is 100% wired to real routes, Zustand stores, and Firestore/API endpoints**—with **zero bluff/placeholder numbers**.

---

## 0. Non-Negotiable Rules (No Bluff Data)
1. **No fake social proof or invented metrics.**
   - Do **not** hardcode `"Trusted by 50K+ Makers"`, `"4.8/5 Customer Rating"`, `"24/7 Support"`, or fake review counts unless computed from real Firestore documents (`reviews`, `orders`).
   - Use truthful copy for the bottom trust strip (see Section 5).
2. **No invented component specs or stock.**
   - All product prices, stock (`stock_qty`), and availability (`coming_soon` / `in_stock` / `out_of_stock`) come from `products` in Firestore via `src/lib/catalogue/queries.ts`.
   - `product_costs/{sku}` is **admin-only** and must **never** be queried or passed to any public page or client component.
3. **Never hotlink external images.**
   - Use local assets in `/public` or `<CategoryIcon categoryId={...} />` from `src/components/shop/category-icon.tsx`.

---

## 1. Top Navigation Bar (`src/components/layout/header.tsx`)

| UI Element | Exact Target / Wiring |
|---|---|
| **Brand Logo (`IU InnovativeyoU`)** | `<Link href="/">` using `BrandLogo` |
| **Home** (active dark pill) | `<Link href="/">` |
| **Products ▾** | `<Link href="/categories">` (dropdown/popover lists real categories from `getCategories()` -> `/categories/[slug]`) |
| **Project Kits** | `<Link href="/kits">` |
| **AI Assistant ✨** | `<Link href="/assistant">` (also accessible via `FloatingAssistant` in `src/components/ai/floating-assistant.tsx`) |
| **Resources ▾** | Dropdown with real routes: Compatibility Checker (`/compatibility`), Project Workspace (`/workspace`), FAQ (`/faq`), Contact (`/contact`) |
| **About** | `<Link href="/about">` |
| **Search Bar** (`Search for components, kits or projects...`) | Existing `<LiveSearchInput />` (`src/components/shop/live-search-input.tsx`), which fetches `/api/search/index` and routes on submit to `/search?q=...` |
| **Wishlist ♥** | `<Link href="/wishlist">` (backed by `/api/wishlist`) |
| **Cart 🛒 + Badge** | `<button onClick={() => setDrawerOpen(true)}>` using `useCartStore` (`src/stores/cart-store.ts`), badge = `items.reduce((sum, i) => sum + i.quantity, 0)` |
| **Sign In / Account** | If signed out: `<Link href="/sign-in">Sign In</Link>`. If signed in: `<Link href="/account">` (session managed via `/api/auth/session` + `__session` cookie) |

---

## 2. Hero Section (`src/app/page.tsx`)

| UI Element | Exact Target / Wiring |
|---|---|
| **Eyebrow Pill** (`Build Smarter. Build Better.`) | Static brand tagline (no fake claims) |
| **Headline** (`Turn Ideas into Innovations`) | Apply `.iyu-gradient-word` to `Innovations` |
| **Primary CTA (`Start Exploring →`)** | `<Link href="/categories">` |
| **Secondary CTA (`▶ Watch Demo`)** | Either open an interactive **Product/AI Walkthrough modal** demonstrating the live AI Assistant & Compatibility Checker, or link to `<Link href="/kits/build">` (`Build Your Own Kit`) so it is 100% functional without a dead video link. |
| **Hero Visual (Right side)** | Local static asset in `/public/images/...` (never hotlinked) |

---

## 3. Horizontal Category Rail (`src/app/page.tsx` or `CategoryRail` client component)

- **Data source:** Fetch real categories from `getCategories()` (Firestore `categories` collection, ordered by `sort_order`).
- **Category Items:** Each pill links to `/categories/${cat.slug}` and renders `<CategoryIcon categoryId={cat.id} />` from `src/components/shop/category-icon.tsx`.
- **Left / Right Arrow Buttons (`<` / `>`):** Scroll the horizontal container smoothly via `containerRef.current.scrollBy({ left: ±280, behavior: "smooth" })`.

---

## 4. Bento Grid (4 Cards)

| Card | Title & Copy | Button / Link Target | Backend Backing |
|---|---|---|---|
| **AI Project Assistant** | *Plan. Learn. Build.* | `<Link href="/assistant">Try AI Assistant →</Link>` | `POST /api/ai/chat`, `GET/POST /api/ai/conversations` |
| **Project Kits** | *Ready-to-build kits for every skill level.* | `<Link href="/kits">` (whole card clickable) | `getActiveKits()` in `src/lib/catalogue/queries.ts` |
| **Compatibility Checker** | *Make sure everything works together.* | `<Link href="/compatibility">` (whole card clickable) | `POST /api/compatibility/check` (`src/lib/compat/engine.ts`) |
| **Build Smarter with InnovativeyoU** (Dark Indigo Card) | *Get project ideas, wiring guidance and code help instantly!* | `<Link href="/assistant">Explore Now →</Link>` (or `/workspace` for logged-in project workspace) | `POST /api/ai/chat` + `/workspace` |

---

## 5. Bottom Trust Strip (Zero Bluff Data)

Replace any unverified numbers (`50K+ Makers`, `4.8/5`) with **truthful, verifiable statements** or live Firestore counts:

1. **GST-Inclusive Transparent Pricing** — `All prices include GST` (links to `/categories`)
2. **Compatibility Verified** — `Check voltage & pinouts before buying` (links to `/compatibility`)
3. **Live Catalogue** — `${publishedProductCount} Components & ${activeKitCount} Kits` (computed on the server from Firestore, or omit count if 0)
4. **Direct Support** — `Order & project help` (links to `/contact`)

---

## 6. Product Cards & Detail Pages (Already Implemented)

- **Component:** `src/components/shop/product-card.tsx` & `src/components/shop/product-detail-client.tsx`
- **Price formatting:** `formatINR(product.price_paise)` + `"Inclusive of all taxes"`
- **Coming Soon (`stock_qty === 0 && availability === "coming_soon"`):**
  - Displays `"Coming soon"` badge
  - Disables `"Add to Cart"` button
  - Renders `"Notify me"` form calling `POST /api/stock-notifications`
- **Mains Caution (`mains_caution === true`):** Renders the safety warning banner.
- **Admin Console (`/admin`):** `src/components/admin/admin-products-panel.tsx` handles search/category/published/availability filters, compliance review queue publishing, integer-rupee price editing with `price_history`, and admin-only `product_costs` inspection via `GET /api/admin/products/[id]/details`.
