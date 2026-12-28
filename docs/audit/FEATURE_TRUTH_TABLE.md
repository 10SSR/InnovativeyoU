# Feature Truth Table — Phases 1–3 (Before & After Fixes)

Generated: 2026-12-28
Raw Playwright run data: [FEATURE_TRUTH_TABLE.json](./FEATURE_TRUTH_TABLE.json)

| ID | Tool | Label | Before | After | Failed Condition / Cause | Evidence |
|---|---|---|---|---|---|---|
| `nav.theme.dark` | Navigation | Theme: Dark | WORKS | WORKS | — | `data-color-scheme=dark` ([01-home-dark.png](./screenshots/01-home-dark.png)) |
| `nav.theme.light` | Navigation | Theme: Light | WORKS | WORKS | — | `data-color-scheme=light` |
| `nav.theme.system` | Navigation | Theme: System | WORKS | WORKS | — | `localStorage.iyu-color-scheme=system` |
| `nav.cookie-dismiss` | Navigation | Cookie notice dismiss | WORKS | WORKS | — | `visibleAfterClick=false` |
| `nav.global-search` | Navigation | Topbar live search | CONDITIONAL | CONDITIONAL | Search index async load >600ms in initial check | Needs longer wait/assertion in dedicated search test |
| `nav.pcb-custom` | Navigation | `/pcb` custom PCB route | ERRORS (404) | WORKS (Coming soon) | `notFound()` threw 404 + Next.js `instant` error | Now renders 200 honest Coming soon + link to PCB Studio ([09-pcb-coming-soon.png](./screenshots/09-pcb-coming-soon.png)) |
| `ask-iu.send` | Ask IU | Send message | WORKS | WORKS | — | Mocked stream rendered HC-SR04 reply + Create PDF guide ([03-ask-iu.png](./screenshots/03-ask-iu.png)) |
| `ask-iu.stop` | Ask IU | Stop generating | UNFINISHED | WORKS | Lacked `AbortController` & Stop button | Added `ai-stop-btn`; verified in `no-dead-buttons.spec.ts` |
| `ask-iu.guest-gate` | Ask IU | Guest signup gate | WORKS | WORKS | — | Signup modal/banner shown on HTTP 403 `SIGNUP_REQUIRED` |
| `ask-iu.assistant-alias` | Ask IU | `/assistant` route | CONDITIONAL | WORKS | Missing `data-theme="ai"` vs `/ai` | Added `data-theme="ai"` to `/assistant/page.tsx` |
| `studio.diversity.8-ideas` | Concept Studio | 8-idea live diversity | CONDITIONAL (6/8) | WORKS (8/8) | Guest cap `6/day` returned 429 on #7/#8 even with zero AI cost | Deterministic cap raised to 60/day; `UNIQUE_FPS=8/8`, 0 generic boxes |
| `studio.header.approve` | Concept Studio | Approve & view 3D | DUPLICATE | WORKS | Shared button with Enhance with AI & overlapped Rebuild 3D | Separated into 3 distinct buttons with distinct tooltips & handlers |
| `studio.header.enhance-ai` | Concept Studio | Enhance with AI | DOES_NOTHING | WORKS | Called `/build` (unused `iyu` code); never changed spec or saved new version | New Designer+Critic `enhanceDesignSpec` saves new version + diff summary + honest "No further improvements found" |
| `studio.header.delete` | Concept Studio | Delete project | CONDITIONAL | WORKS | Used native `window.confirm()` | Replaced with in-page confirmation dialog |
| `studio.header.share` | Concept Studio | Share to Community | CONDITIONAL | WORKS | Only rendered if unused `builtCode` existed | Now visible whenever project has parts |
| `studio.chat.send` | Concept Studio | Chat revisions (5 edits) | UNFINISHED | WORKS | Failed completely without Gemini API key | Added `reviseDesignSpecDeterministically`; all 5 edits + honest decline pass unit CI |
| `studio.landing.make-detailed` | Concept Studio | Make it more detailed | DOES_NOTHING | WORKS | Returned identical spec (`parts 9 -> 9; svgChanged=false`) | Wired to `enhanceDesignSpec` via `/api/studio/plan` |
| `studio.landing.submit` | Concept Studio | Generate concept spec | CONDITIONAL | WORKS | Pre-hydration submit wiped typed textarea | Fixed with DOM-ref fallback + `ideaDirtyRef` |
| `studio.drawing.sheet-size` | Concept Studio | A3 / A4 selector | WORKS | WORKS | — | Footer updates to A4/A3 |
| `studio.drawing.scale` | Concept Studio | Scale preset | WORKS | WORKS | — | Footer updates to 1:2 |
| `studio.drawing.dims/hidden/center/balloons` | Concept Studio | Drawing layer toggles | WORKS* | WORKS | Initial script accidentally measured toolbar icon SVG (263 bytes) | Fixed selector in `no-dead-buttons.spec.ts` asserts real drawing SVG length changes |
| `studio.drawing.zoom-and-reset` | Concept Studio | Zoom in / out / reset | WORKS | WORKS | — | 115% -> 85% -> 100% |
| `studio.drawing.export-svg` | Concept Studio | Export SVG | WORKS | WORKS | — | 294,905 bytes valid SVG with mm dimensions |
| `studio.drawing.export-dxf` | Concept Studio | Export DXF | WORKS | WORKS | — | 152,672 bytes, 33,893 lines, HEADER+TABLES+ENTITIES+EOF |
| `studio.drawing.export-pdf` | Concept Studio | Export PDF | WORKS (11.8 MB) | WORKS (<3 MB) | Uncompressed PNG + no `onerror` handler | Switched to JPEG 0.92 + `onerror` toast |
| `studio.landing.raw-json` | Concept Studio | Toggle raw spec JSON | WORKS | WORKS | — | JSON block visible on toggle |
| `shop.coming-soon._kits` | Shop | `/kits` coming-soon check | CONDITIONAL | WORKS | Budget dropdown showed `Under ₹1,000 / ₹2,500 / ₹5,000` | Hidden when `!isShopLive`; 0 `₹` matches verified |
| `shop.product.detail-coming-soon` | Shop | Product detail coming-soon | CONDITIONAL | WORKS | JSON-LD leaked `offers.price`, Delivery Estimate & Price-drop alert shown, **black-on-black unreadable buttons** (`text-primary-foreground`) | Fixed `text-primary-fg` across 6 files, omitted JSON-LD `offers`, gated Delivery & Price-drop alert ([after screenshot](./screenshots/04-product-coming-soon-after.png)) |
| `circuit.run-step-reset` | Circuit Simulator | Run/Pause/Step/Reset | WORKS | WORKS | — | Button toggled to `Pause` ([05-circuit-sim.png](./screenshots/05-circuit-sim.png)) |
| `pcb.tabs` | PCB Studio | 4 workspace tabs | WORKS | WORKS | — | All 4 tabs clicked cleanly ([06-pcb-studio.png](./screenshots/06-pcb-studio.png)) |
| `mini.controller.connect` | Other Mini Tools | Controller Mock ON / Disconnected | FAKE | WORKS | Echoed `RX (loopback): OK FWD` while Disconnected | Fixed to log `[offline] Not connected` without fake RX |
| `mini.dxf-export.dxf` | Other Mini Tools | DXF Export download | CONDITIONAL | WORKS | Missing `HEADER` (`$INSUNITS`) and `TABLES` | Added standards-compliant AC1009 HEADER + TABLES + LAYER |
| `mini.arm-lab` | Other Mini Tools | Arm Lab add link & IK | WORKS | WORKS | — | `Link 3` + `Solved:` readout verified |
| `mini.pid-lab.preset` | Other Mini Tools | PID Lab preset | WORKS | WORKS | — | SVG curve changed |
| `history.filters` | History | Filter tabs | WORKS | WORKS | — | `aria-selected='true'` updated |
| `community.feed.create` | Community | Create post | WORKS | WORKS | — | Modal / sign-in prompt opened |
| `community.onboarding.page` | Community | Onboarding hydration | ERRORS | WORKS | SSR/client `authReady` mismatch caused React hydration crash | Fixed via `useSyncExternalStore`; 0 page errors verified |
| `workspace.command-deck.ai` | Workspace | Command Deck IU Core chat | ERRORS | WORKS | Called `res.json()` on NDJSON stream from `/api/ai/chat` | Fixed to parse NDJSON events cleanly |
| `unit.reliability` / `unit.review-board` | Tests | Vitest suites | ERRORS | WORKS | Missing `vi.mock("server-only", () => ({}))` | Added mocks; **55/55 suites (344/344 tests) pass** |
| `lint.eslint` | Quality Gate | ESLint (`eslint --quiet`) | ERRORS (17) | WORKS (0) | Conditional `useEffect` in `hero.tsx` + 16 React 19 rules | Fixed cleanly; **0 errors** |
