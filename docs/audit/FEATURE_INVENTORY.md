# Feature Inventory — Phase 0

Generated: 2026-12-28T09:39:24.640Z

## Summary

- **Source files scanned:** 537
- **Registered features in `src/features/features.registry.ts`:** 154
- **Desktop routes crawled (1280px):** 73
- **Mobile routes crawled (390px):** 17
- **Total JSX `<button>` elements:** 513
- **Total JSX `<Link>/<a>` elements:** 268
- **Elements with `data-feature-id` (baseline before Phase 4):** 0

## Static Analysis Findings (Baseline)

| Check | Count | Notes |
|---|---|---|
| Empty handlers (`() => {}`) | 0 | Clean |
| `console.log()` calls | 0 | Clean |
| Dead links (`href="#"`) | 0 | Clean |
| TODO/FIXME/not implemented | 3 | Only placeholder-detector regexes in `guide-adapter.ts` |
| Buttons without onClick/submit/disabled | 1 | False positive on multiline `theme-toggle.tsx` ref callback |
| Always-disabled inputs | 6 | Read-only email input in `account-client.tsx` + dynamic count checks in filter sidebar |
| Native dialogs (`window.confirm`) | 2 | `studio-project-client.tsx:519` (replace with in-page confirm) |
| `coming soon` references in TSX | 53 | Shop coming-soon mode + Community Phase 2/3 pages |

## Route Crawl Issues Found (Signed Out)

| Route | Viewport | Status | Issue |
|---|---|---|---|
| `/kits` | desktop | 200 | GET http://localhost:3000/api/search/index (net::ERR_ABORTED) |
| `/wishlist` | desktop | 200 | GET http://localhost:3000/shop?notice=coming_soon&_rsc=EeE75PGwc3E2aiuB (net::ERR_ABORTED) |
| `/pcb` | desktop | 404 | Failed to load resource: the server responded with a status of 404 (Not Found) | Encountered a script tag while rendering React component. Scripts inside React components are never |
| `/community/onboarding` | desktop | 200 | Error: Hydration failed because the server rendered HTML didn't match the client. As a result this tree will be regenerated on the client. This can happen if a SSR-ed Client Compon |
| `/pcb` | mobile | 404 | Failed to load resource: the server responded with a status of 404 (Not Found) | Encountered a script tag while rendering React component. Scripts inside React components are never |

## Features by Tool Group

| Tool Group | Registered Entries |
|---|---|
| Navigation | 22 |
| Ask IU | 12 |
| Concept Studio | 51 |
| Shop | 10 |
| Circuit Simulator | 7 |
| PCB Studio | 4 |
| Print Prep | 1 |
| Other Mini Tools | 13 |
| Community | 12 |
| History | 4 |
| Guides / PDF | 1 |
| Account | 5 |
| Workspace | 1 |
| Custom Projects | 2 |
| Admin | 5 |
| Marketing / Legal | 4 |

## Full Registry Table

| ID | Tool | Label | Route | Auth | Coming Soon | Expected Effect |
|---|---|---|---|---|---|---|
| `nav.skip-content` | Navigation | Skip to content | `/` | public | No | Moves focus/scroll to main content region. |
| `nav.logo-expand` | Navigation | Expand InnovativeyoU logo | `/` | public | No | Opens LogoLightbox modal overlay. |
| `nav.sidebar.toggle` | Navigation | Toggle mobile sidebar drawer | `/` | public | No | Sets data-open='true' on #site-sidebar and focuses first link. |
| `nav.theme.light` | Navigation | Theme: Light | `/` | public | No | Sets data-color-scheme='light' on <html> and persists preference. |
| `nav.theme.dark` | Navigation | Theme: Dark | `/` | public | No | Sets data-color-scheme='dark' on <html> and persists preference. |
| `nav.theme.system` | Navigation | Theme: System | `/` | public | No | Sets colour scheme to match prefers-color-scheme. |
| `nav.home` | Navigation | Home nav link | `/` | public | No | Navigates to /. |
| `nav.shop` | Navigation | All Products nav link | `/` | public | No | Navigates to /shop. |
| `nav.kits` | Navigation | Project Kits nav link | `/` | public | No | Navigates to /kits. |
| `nav.workspace` | Navigation | Project Workspace nav link | `/` | public | No | Navigates to /workspace (or redirects to /sign-in when signed out). |
| `nav.ai` | Navigation | IU AI Assistant nav link | `/` | public | No | Navigates to /ai. |
| `nav.checker` | Navigation | Compatibility Checker nav link | `/` | public | No | Navigates to /compatibility. |
| `nav.custom` | Navigation | Custom Projects nav link | `/` | public | No | Navigates to /custom. |
| `nav.print` | Navigation | Custom 3D Prints nav link | `/` | public | No | Navigates to /print which redirects to /custom/new?type=3d-print. |
| `nav.pcb-custom` | Navigation | Custom PCB service route | `/pcb` | public | Yes | Shows honest coming-soon / unavailable message or stays hidden. |
| `nav.community` | Navigation | Community nav link | `/` | public | No | Navigates to /community. |
| `nav.recent` | Navigation | Recent & Viewed nav link | `/` | public | No | Navigates to /me/recent. |
| `nav.wishlist` | Navigation | Wishlist nav link | `/` | public | No | Navigates to /account/wishlist or /sign-in when signed out. |
| `nav.orders` | Navigation | Orders nav link | `/` | public | No | Navigates to /account/orders or /sign-in when signed out. |
| `nav.global-search` | Navigation | Topbar live search input | `/` | public | No | Opens live search dropdown after 2+ characters. |
| `nav.floating-assistant` | Navigation | Floating Ask IU button | `/` | public | No | Toggles compact Ask IU chat panel overlay. |
| `nav.cookie-dismiss` | Navigation | Cookie notice accept/dismiss | `/` | public | No | Hides cookie notice permanently in localStorage. |
| `ask-iu.prompt-input` | Ask IU | Ask IU prompt input | `/ai` | public | No | Updates input value and enables Send button. |
| `ask-iu.send` | Ask IU | Send message | `/ai` | public | No | Appends user bubble and streams assistant reply or honest error/fallback. |
| `ask-iu.stop` | Ask IU | Stop generating | `/ai` | public | No | Cancels fetch via AbortController and re-enables prompt input. |
| `ask-iu.starter-1` | Ask IU | Starter prompt chip | `/ai` | public | No | Submits selected starter prompt to /api/ai/chat. |
| `ask-iu.new-chat` | Ask IU | New chat | `/ai` | public | No | Resets messages array and conversationId. |
| `ask-iu.history-panel` | Ask IU | Chat history sidebar | `/ai` | public | No | Loads/searches/renames/pins/deletes conversations. |
| `ask-iu.create-guide` | Ask IU | Create PDF guide | `/ai` | public | No | Streams progress from /api/guides and renders GuideCard with download or sign-in prompt. |
| `ask-iu.save-to-project` | Ask IU | Save to Project | `/ai` | public | No | Shows sign-in toast when guest or saves note when signed in. |
| `ask-iu.add-parts-list` | Ask IU | Add suggested part to parts list | `/ai` | public | No | Increments parts list store and shows success toast. |
| `ask-iu.add-all-parts-list` | Ask IU | Add all suggested parts to list | `/ai` | public | No | Adds multiple items to parts list store and shows toast. |
| `ask-iu.guest-gate` | Ask IU | Guest limit signup gate | `/ai` | public | No | Displays Sign up free & Sign in links preserving conversation return path. |
| `ask-iu.assistant-alias` | Ask IU | Assistant alias route (/assistant) | `/assistant` | public | No | Renders Ask IU chat interface cleanly with matching AI theme. |
| `studio.landing.back-workspace` | Concept Studio | Back to Workspace | `/workspace/studio` | public | No | Navigates to /workspace. |
| `studio.landing.idea-input` | Concept Studio | Idea description input | `/workspace/studio` | public | No | Updates value and persists draft idea in localStorage. |
| `studio.landing.submit` | Concept Studio | Generate concept spec | `/workspace/studio` | public | No | Shows drawing, parts list, provenance note, and assumptions (or clarifies nonsense input). |
| `studio.landing.sample-0` | Concept Studio | Sample concept card 1 | `/workspace/studio` | public | No | Opens draft preview with drawing sheet and parts table. |
| `studio.landing.sample-1` | Concept Studio | Sample concept card 2 | `/workspace/studio` | public | No | Opens draft preview with drawing sheet and parts table. |
| `studio.landing.sample-2` | Concept Studio | Sample concept card 3 | `/workspace/studio` | public | No | Opens draft preview with drawing sheet and parts table. |
| `studio.landing.make-detailed` | Concept Studio | Make it more detailed (landing) | `/workspace/studio` | public | No | Updates draft spec with added detail or honest 'No further improvements found' message. |
| `studio.landing.raw-json` | Concept Studio | Toggle raw spec JSON | `/workspace/studio` | public | No | Toggles visibility of [data-testid='studio-spec-json']. |
| `studio.header.back` | Concept Studio | Back to Concept Studio list | `/workspace/studio/[id]` | signed_in | No | Navigates to /workspace/studio. |
| `studio.header.rename` | Concept Studio | Rename project (pencil) | `/workspace/studio/[id]` | signed_in | No | Shows input + Save; saves updated title to project state and API. |
| `studio.header.undo` | Concept Studio | Undo version | `/workspace/studio/[id]` | signed_in | No | Decrements active version number and restores prior spec/drawing/3D. |
| `studio.header.redo` | Concept Studio | Redo version | `/workspace/studio/[id]` | signed_in | No | Increments active version number and restores newer spec/drawing/3D. |
| `studio.header.versions` | Concept Studio | Versions toggle | `/workspace/studio/[id]` | signed_in | No | Toggles [data-testid='studio-version-history'] with selectable/restorable versions. |
| `studio.header.delete` | Concept Studio | Delete project | `/workspace/studio/[id]` | signed_in | No | Shows in-page confirm (not window.confirm), deletes via DELETE /api/studio/projects/[id], routes to /workspace/studio. |
| `studio.header.rebuild-3d` | Concept Studio | Rebuild 3D | `/workspace/studio/[id]` | signed_in | No | Increments rebuildNonce, shows toast, re-assembles scene cleanly. |
| `studio.header.approve` | Concept Studio | Approve & view 3D | `/workspace/studio/[id]` | signed_in | No | Sets approvedVersion, shows Approved badge, switches mainMode to 3d. |
| `studio.header.enhance-ai` | Concept Studio | Enhance with AI | `/workspace/studio/[id]` | signed_in | No | Creates new version with changed parts/shapes/fingerprint (or honestly states 'No further improvements found'). Undo restores previous version. |
| `studio.header.share` | Concept Studio | Share to Community | `/workspace/studio/[id]` | signed_in | No | Calls POST /api/community/posts and shows honest toast. |
| `studio.mode.drawing` | Concept Studio | 2D Drawing Sheet mode | `/workspace/studio/[id]` | signed_in | No | Shows [data-testid='studio-drawing-panel'] and updates URL ?view=2d. |
| `studio.mode.3d` | Concept Studio | Interactive 3D View mode | `/workspace/studio/[id]` | signed_in | No | Shows [data-testid='studio-3d-viewer'] and updates URL ?view=3d. |
| `studio.left.parts` | Concept Studio | Parts tab | `/workspace/studio/[id]` | signed_in | No | Renders [data-testid='studio-parts-table']. |
| `studio.left.tree` | Concept Studio | Tree tab | `/workspace/studio/[id]` | signed_in | No | Renders [data-testid='studio-assembly-tree']. |
| `studio.left.params` | Concept Studio | Params tab | `/workspace/studio/[id]` | signed_in | No | Renders [data-testid='studio-params-panel']. |
| `studio.drawing.sheet-size` | Concept Studio | Drawing sheet size (A3/A4) | `/workspace/studio` | public | No | Updates SVG sheet label and footer badge. |
| `studio.drawing.scale` | Concept Studio | Drawing scale preset | `/workspace/studio` | public | No | Re-projects drawing SVG and updates scale label. |
| `studio.drawing.dims` | Concept Studio | Toggle Dimensions | `/workspace/studio` | public | No | Updates SVG DOM to add/remove dimension annotations. |
| `studio.drawing.hidden` | Concept Studio | Toggle Hidden lines | `/workspace/studio` | public | No | Updates SVG DOM hidden layer. |
| `studio.drawing.center` | Concept Studio | Toggle Centre lines | `/workspace/studio` | public | No | Updates SVG DOM centre layer. |
| `studio.drawing.balloons` | Concept Studio | Toggle Balloons | `/workspace/studio` | public | No | Updates SVG DOM balloon callouts. |
| `studio.drawing.zoom-in` | Concept Studio | Drawing zoom in | `/workspace/studio` | public | No | Increases zoom percentage readout and CSS scale transform. |
| `studio.drawing.zoom-out` | Concept Studio | Drawing zoom out | `/workspace/studio` | public | No | Decreases zoom percentage readout and CSS scale transform. |
| `studio.drawing.reset` | Concept Studio | Drawing reset view | `/workspace/studio` | public | No | Restores 100% zoom and clears pan offset. |
| `studio.drawing.export-svg` | Concept Studio | Export SVG | `/workspace/studio` | public | No | Triggers .svg download containing valid SVG XML and dimensions. |
| `studio.drawing.export-dxf` | Concept Studio | Export DXF | `/workspace/studio` | public | No | Triggers .dxf download with HEADER, TABLES, ENTITIES, EOF. |
| `studio.drawing.export-pdf` | Concept Studio | Export PDF | `/workspace/studio` | public | No | Triggers valid non-empty .pdf download matching sheet size. |
| `studio.parts.add-all-list` | Concept Studio | Add all parts to parts list | `/workspace/studio` | public | No | Populates parts-list store and shows success toast. |
| `studio.parts.row-add-list` | Concept Studio | Add single part to list | `/workspace/studio` | public | No | Adds part to parts-list store and shows success toast. |
| `studio.chat.input` | Concept Studio | Chat revision input | `/workspace/studio/[id]` | signed_in | No | Updates value and enables Send revision button. |
| `studio.chat.send` | Concept Studio | Send chat revision | `/workspace/studio/[id]` | signed_in | No | Creates new version modifying spec (or states honestly why it couldn't). |
| `studio.3d.view-iso` | Concept Studio | 3D View presets (front/back/left/right/top/bottom/iso) | `/workspace/studio/[id]` | signed_in | No | Updates camera orientation and target to fit model bounds. |
| `studio.3d.projection` | Concept Studio | Toggle Persp/Ortho projection | `/workspace/studio/[id]` | signed_in | No | Button toggles Persp <-> Ortho label and updates camera. |
| `studio.3d.display-mode` | Concept Studio | 3D Display mode selector | `/workspace/studio/[id]` | signed_in | No | Updates mesh/edge material visibility live. |
| `studio.3d.labels` | Concept Studio | Toggle 3D Labels | `/workspace/studio/[id]` | signed_in | No | Toggles label pill buttons. |
| `studio.3d.measure` | Concept Studio | 3D Measure tool | `/workspace/studio/[id]` | signed_in | No | Shows [data-testid='studio-3d-measure-readout'] overlay. |
| `studio.3d.explode` | Concept Studio | Exploded view slider | `/workspace/studio/[id]` | signed_in | No | Updates percentage readout and translates meshes in scene. |
| `studio.3d.section` | Concept Studio | Section plane axis | `/workspace/studio/[id]` | signed_in | No | Reveals section slider and updates WebGL clippingPlanes. |
| `studio.3d.export-glb` | Concept Studio | Export GLB | `/workspace/studio/[id]` | signed_in | No | Triggers .glb download. |
| `studio.3d.export-stl` | Concept Studio | Export STL | `/workspace/studio/[id]` | signed_in | No | Triggers .stl download. |
| `studio.3d.export-obj` | Concept Studio | Export OBJ | `/workspace/studio/[id]` | signed_in | No | Triggers .obj download. |
| `studio.3d.help` | Concept Studio | 3D Keyboard shortcuts dialog | `/workspace/studio/[id]` | signed_in | No | Toggles [data-testid='studio-3d-help-dialog']. |
| `studio.3d.reset-controls` | Concept Studio | Reset 3D view controls | `/workspace/studio/[id]` | signed_in | No | Restores default 3D viewer controls. |
| `shop.home.browse` | Shop | Browse All Components | `/shop` | public | No | Lists products with 'Coming soon' badge and Add to parts list. |
| `shop.product.add-parts-list` | Shop | Add to my parts list | `/shop` | public | No | Adds product to parts list and shows confirmation toast. |
| `shop.product.notify-me` | Shop | Notify me button | `/shop` | public | No | Opens waitlist modal/form submitting to /api/shop-waitlist. |
| `shop.product.compare` | Shop | Compare product toggle | `/shop` | public | No | Updates CompareTray state (max 4 items). |
| `shop.kits.catalogue` | Shop | Kits filter bar | `/kits` | public | No | Updates visible kit cards. |
| `shop.kits.build-own` | Shop | Build Your Own Kit slot builder | `/kits/build` | public | No | Changes kit template slots and computes compatibility verdict. |
| `shop.parts-list.page` | Shop | My Parts List actions | `/parts-list` | public | No | Shows empty state with Browse link or saved items with export actions. |
| `shop.cart.coming-soon` | Shop | Cart route (disabled in coming_soon) | `/cart` | public | Yes | Redirects to /shop with coming-soon notice; no prices or checkout. |
| `shop.search.page` | Shop | Catalogue search & filters | `/search` | public | No | Filters catalogue items smoothly. |
| `shop.compat.add` | Shop | Compatibility Checker picker | `/compatibility` | public | No | Fetches compatibility report and renders verdict badge. |
| `circuit.board-select` | Circuit Simulator | Board selector (Uno/Nano) | `/workspace/tools/circuit-sim` | public | No | Updates board symbol on SVG canvas. |
| `circuit.examples` | Circuit Simulator | Examples menu | `/workspace/tools/circuit-sim` | public | No | Reveals example buttons (Blink, etc.). |
| `circuit.run` | Circuit Simulator | Run / Pause simulation | `/workspace/tools/circuit-sim` | public | No | Toggles button label Run <-> Pause and increments CPU cycles. |
| `circuit.step` | Circuit Simulator | Step simulation | `/workspace/tools/circuit-sim` | public | No | Updates pin snapshot and cycle readout. |
| `circuit.reset` | Circuit Simulator | Reset simulation | `/workspace/tools/circuit-sim` | public | No | Stops sim and resets cycle count to 0. |
| `circuit.undo` | Circuit Simulator | Undo circuit edit | `/workspace/tools/circuit-sim` | public | No | Restores previous circuit state. |
| `circuit.redo` | Circuit Simulator | Redo circuit edit | `/workspace/tools/circuit-sim` | public | No | Re-applies circuit state. |
| `pcb.launcher` | PCB Studio | PCB Studio workspace tabs | `/workspace/tools/pcb-viewer` | public | No | Renders active PCB Studio panel. |
| `pcb.save-json` | PCB Studio | Export project JSON | `/workspace/tools/pcb-viewer` | public | No | Triggers JSON download and updates status bar. |
| `pcb.undo` | PCB Studio | Undo PCB action | `/workspace/tools/pcb-viewer` | public | No | Restores previous board state. |
| `pcb.redo` | PCB Studio | Redo PCB action | `/workspace/tools/pcb-viewer` | public | No | Advances board state. |
| `print-prep.frame` | Print Prep | Print Prep title & slicer studio | `/workspace/tools/print-prep` | public | No | Updates draft title and autosaves to History. |
| `mini.launcher` | Other Mini Tools | Engineering Tools launcher tiles | `/workspace/tools` | public | No | Navigates to selected tool route. |
| `mini.arm-lab.add-link` | Other Mini Tools | Arm Lab: Add link | `/workspace/tools/arm-lab` | public | No | Increases link count in SVG and joint panel. |
| `mini.arm-lab.solve-ik` | Other Mini Tools | Arm Lab: Solve IK | `/workspace/tools/arm-lab` | public | No | Updates J1/J2 angles and displays solved readout. |
| `mini.blocks.frame` | Other Mini Tools | Blocks code generator | `/workspace/tools/blocks` | public | No | Updates generated code preview when blocks or language change. |
| `mini.calculators.frame` | Other Mini Tools | Engineering Calculators | `/workspace/tools/calculators` | public | No | Recomputes outputs live as inputs change. |
| `mini.camera-lab.blob` | Other Mini Tools | Camera Lab HSV detector | `/workspace/tools/camera-lab` | public | No | Displays detected centroid & area on synthetic/uploaded image. |
| `mini.controller.stop` | Other Mini Tools | Controller Emergency STOP | `/workspace/tools/controller` | public | No | Resets sliders to 0 and appends TX STOP to telemetry log. |
| `mini.controller.connect` | Other Mini Tools | Controller Mock connection toggle | `/workspace/tools/controller` | public | No | When Disconnected, commands must NOT echo fake RX OK responses. |
| `mini.dxf-export.dxf` | Other Mini Tools | DXF Export download | `/workspace/tools/dxf-export` | public | No | Downloads .dxf file containing HEADER + ENTITIES + EOF. |
| `mini.pid-lab.preset` | Other Mini Tools | PID Lab tuning presets | `/workspace/tools/pid-lab` | public | No | Updates gain sliders, graph curve, and generated code. |
| `mini.report.frame` | Other Mini Tools | Report & Viva Prep editor | `/workspace/tools/report` | public | No | Exports report files and shows honest error when AI key is absent. |
| `mini.robot-arena.frame` | Other Mini Tools | Robot Arena simulation | `/workspace/tools/robot-arena` | public | No | Runs/pauses robot motion and updates ultrasonic ray & trail. |
| `mini.strength-check.result` | Other Mini Tools | Strength Check calculator | `/workspace/tools/strength-check` | public | No | Updates PASS/WARN/FAIL status and stress readout. |
| `community.feed.create` | Community | Create post | `/community` | public | No | Opens CreatePostModal (prompts sign-in if guest). |
| `community.feed.your-story` | Community | Your story button | `/community` | public | No | Opens CreatePostModal. |
| `community.nav.explore` | Community | Explore tab | `/community` | public | No | Navigates to /community/explore. |
| `community.nav.search` | Community | Search tab | `/community` | public | No | Navigates to /community/search. |
| `community.nav.qa` | Community | Q&A tab | `/community` | public | No | Navigates to /community/qa. |
| `community.nav.groups` | Community | Groups (Phase 2 coming soon) | `/community/groups` | public | Yes | Displays honest coming-soon explanation. |
| `community.nav.messages` | Community | Direct Messages (Phase 2 coming soon) | `/community/messages` | public | Yes | Displays honest coming-soon explanation. |
| `community.nav.challenges` | Community | Challenges (Phase 2 coming soon) | `/community/challenges` | public | Yes | Displays honest coming-soon explanation. |
| `community.nav.demos` | Community | Demos short video (Phase 3 coming soon) | `/community/demos` | public | Yes | Displays honest coming-soon explanation. |
| `community.onboarding.page` | Community | Community onboarding & profile editor | `/community/onboarding` | public | No | Renders cleanly without hydration errors and prompts sign-in or shows form. |
| `community.post.like` | Community | Like post | `/community` | signed_in | No | Updates heart icon and count optimistically (or prompts sign-in). |
| `community.post.save` | Community | Save post | `/community` | signed_in | No | Toggles bookmark icon (or prompts sign-in). |
| `history.all.page` | History | All History page | `/history` | public | No | Shows saved items or honest empty state with CTA. |
| `history.filter.all` | History | History filter: All | `/history` | public | No | Sets aria-selected='true' and displays all items. |
| `history.filter.concept-studio` | History | History filter: Concept Studio | `/history` | public | No | Updates aria-selected and filters list. |
| `history.filter.ask-iu` | History | History filter: Ask IU | `/history` | public | No | Updates aria-selected and filters list. |
| `guides.account.page` | Guides / PDF | My PDF Guides page | `/account/guides` | signed_in | No | Protected by auth; redirects guests to /sign-in?next=/account/guides. |
| `account.sign-in` | Account | Sign In page | `/sign-in` | public | No | Authenticates via Firebase and sets __session cookie. |
| `account.sign-up` | Account | Sign Up page | `/sign-up` | public | No | Validates inputs and creates account. |
| `account.forgot-password` | Account | Forgot Password page | `/forgot-password` | public | No | Submits reset request and displays confirmation/error. |
| `account.profile` | Account | Account profile & settings | `/account` | signed_in | No | Redirects guests to /sign-in; allows signed-in edits. |
| `account.orders` | Account | Orders page | `/account/orders` | signed_in | No | Redirects guests to /sign-in. |
| `workspace.command-deck` | Workspace | Workspace Command Deck | `/workspace` | public | No | Renders interactive workspace hub cleanly. |
| `custom.landing` | Custom Projects | Custom Projects landing | `/custom` | public | No | Links into /custom/new request form. |
| `custom.new.form` | Custom Projects | Custom Request form & STL preview | `/custom/new` | public | No | Computes STL volume/dimensions locally and submits request. |
| `admin.dashboard` | Admin | Admin Dashboard | `/admin` | admin | No | Redirects non-admin/guests to /sign-in. |
| `admin.shop-mode` | Admin | Admin Shop Mode toggle | `/admin/shop` | admin | No | Protected by admin guard. |
| `admin.studio` | Admin | Admin Concept Studio metrics | `/admin/studio` | admin | No | Protected by admin guard. |
| `admin.studio-traces` | Admin | Admin Studio traces | `/admin/studio/traces` | admin | No | Protected by admin guard. |
| `admin.community-reports` | Admin | Admin Community reports | `/admin/community/reports` | admin | No | Protected by admin guard. |
| `marketing.contact` | Marketing / Legal | Contact form | `/contact` | public | No | Validates fields and displays success or honest error. |
| `marketing.about` | Marketing / Legal | About page | `/about` | public | No | Renders cleanly with zero errors. |
| `marketing.faq` | Marketing / Legal | FAQ page | `/faq` | public | No | Renders cleanly with zero errors. |
| `marketing.blog` | Marketing / Legal | Engineering Guides / Blog | `/blog` | public | No | Renders cleanly with zero errors. |

## All Crawled Desktop Routes

| Route | Status | Final URL | Elements | Visible | With `data-testid` |
|---|---|---|---|---|---|
| `/` | 200 | `/` | 102 | 94 | 54 |
| `/about` | 200 | `/about` | 66 | 58 | 29 |
| `/blog` | 200 | `/blog` | 65 | 57 | 29 |
| `/contact` | 200 | `/contact` | 67 | 59 | 29 |
| `/faq` | 200 | `/faq` | 62 | 54 | 29 |
| `/legal/privacy` | 200 | `/legal/privacy` | 62 | 54 | 29 |
| `/legal/returns` | 200 | `/legal/returns` | 62 | 54 | 29 |
| `/legal/shipping` | 200 | `/legal/shipping` | 62 | 54 | 29 |
| `/legal/terms` | 200 | `/legal/terms` | 62 | 54 | 29 |
| `/sign-in` | 200 | `/sign-in` | 68 | 60 | 29 |
| `/sign-up` | 200 | `/sign-up` | 68 | 60 | 29 |
| `/forgot-password` | 200 | `/forgot-password` | 64 | 56 | 29 |
| `/reset-password` | 200 | `/reset-password` | 65 | 57 | 29 |
| `/ai` | 200 | `/ai` | 74 | 62 | 33 |
| `/assistant` | 200 | `/assistant` | 74 | 62 | 33 |
| `/compatibility` | 200 | `/compatibility` | 64 | 56 | 29 |
| `/history` | 200 | `/history` | 75 | 67 | 42 |
| `/me/recent` | 200 | `/me/recent` | 63 | 55 | 29 |
| `/shop` | 200 | `/shop` | 143 | 134 | 56 |
| `/kits` | 200 | `/kits` | 105 | 97 | 29 |
| `/kits/build` | 200 | `/kits/build` | 82 | 74 | 29 |
| `/categories` | 200 | `/categories` | 245 | 236 | 84 |
| `/search` | 200 | `/search` | 231 | 223 | 89 |
| `/parts-list` | 200 | `/parts-list` | 64 | 56 | 29 |
| `/cart` | 200 | `/shop?notice=coming_soon` | 66 | 54 | 29 |
| `/wishlist` | 200 | `/parts-list` | 66 | 56 | 29 |
| `/custom` | 200 | `/custom` | 70 | 62 | 33 |
| `/custom/new` | 200 | `/custom/new` | 78 | 70 | 36 |
| `/print` | 200 | `/custom/new?type=3d-print` | 78 | 70 | 36 |
| `/pcb` | 404 | `/pcb` | 66 | 58 | 29 |
| `/workspace` | 200 | `/workspace` | 78 | 65 | 45 |
| `/workspace/studio` | 200 | `/workspace/studio` | 73 | 64 | 40 |
| `/workspace/tools` | 200 | `/workspace/tools` | 77 | 69 | 44 |
| `/workspace/tools/arm-lab` | 200 | `/workspace/tools/arm-lab` | 79 | 69 | 36 |
| `/workspace/tools/blocks` | 200 | `/workspace/tools/blocks` | 89 | 77 | 45 |
| `/workspace/tools/calculators` | 200 | `/workspace/tools/calculators` | 87 | 77 | 54 |
| `/workspace/tools/camera-lab` | 200 | `/workspace/tools/camera-lab` | 73 | 62 | 35 |
| `/workspace/tools/circuit-sim` | 200 | `/workspace/tools/circuit-sim` | 130 | 121 | 78 |
| `/workspace/tools/controller` | 200 | `/workspace/tools/controller` | 79 | 68 | 38 |
| `/workspace/tools/dxf-export` | 200 | `/workspace/tools/dxf-export` | 80 | 69 | 41 |
| `/workspace/tools/pcb-viewer` | 200 | `/workspace/tools/pcb-viewer` | 95 | 84 | 57 |
| `/workspace/tools/pid-lab` | 200 | `/workspace/tools/pid-lab` | 88 | 76 | 50 |
| `/workspace/tools/print-prep` | 200 | `/workspace/tools/print-prep` | 92 | 81 | 43 |
| `/workspace/tools/report` | 200 | `/workspace/tools/report` | 82 | 71 | 43 |
| `/workspace/tools/robot-arena` | 200 | `/workspace/tools/robot-arena` | 76 | 65 | 42 |
| `/workspace/tools/strength-check` | 200 | `/workspace/tools/strength-check` | 72 | 64 | 32 |
| `/community` | 200 | `/community` | 86 | 70 | 53 |
| `/community/explore` | 200 | `/community/explore` | 85 | 71 | 52 |
| `/community/search` | 200 | `/community/search` | 82 | 68 | 49 |
| `/community/qa` | 200 | `/community/qa` | 85 | 71 | 52 |
| `/community/groups` | 200 | `/community/groups` | 81 | 67 | 48 |
| `/community/messages` | 200 | `/community/messages` | 81 | 67 | 48 |
| `/community/challenges` | 200 | `/community/challenges` | 81 | 67 | 48 |
| `/community/demos` | 200 | `/community/demos` | 81 | 67 | 48 |
| `/community/notifications` | 200 | `/community/notifications` | 82 | 68 | 48 |
| `/community/onboarding` | 200 | `/community/onboarding` | 82 | 68 | 49 |
| `/account` | 200 | `/sign-in?next=%2Faccount` | 68 | 60 | 29 |
| `/account/orders` | 200 | `/sign-in?next=%2Faccount%2Forders` | 68 | 60 | 29 |
| `/account/wishlist` | 200 | `/sign-in?next=%2Faccount%2Fwishlist` | 68 | 60 | 29 |
| `/account/guides` | 200 | `/sign-in?next=%2Faccount%2Fguides` | 68 | 60 | 29 |
| `/account/custom` | 200 | `/sign-in?next=%2Faccount%2Fcustom` | 68 | 60 | 29 |
| `/checkout` | 200 | `/sign-in?next=%2Fcheckout` | 68 | 60 | 29 |
| `/admin` | 200 | `/sign-in?next=%2Fadmin` | 68 | 60 | 29 |
| `/admin/shop` | 200 | `/sign-in?next=%2Fadmin%2Fshop` | 68 | 60 | 29 |
| `/admin/shop-waitlist` | 200 | `/sign-in?next=%2Fadmin%2Fshop-waitlist` | 68 | 60 | 29 |
| `/admin/studio` | 200 | `/sign-in?next=%2Fadmin%2Fstudio` | 68 | 60 | 29 |
| `/admin/studio/traces` | 200 | `/sign-in?next=%2Fadmin%2Fstudio%2Ftraces` | 68 | 60 | 29 |
| `/admin/custom` | 200 | `/sign-in?next=%2Fadmin%2Fcustom` | 68 | 60 | 29 |
| `/admin/pins` | 200 | `/sign-in?next=%2Fadmin%2Fpins` | 68 | 60 | 29 |
| `/admin/blueprints` | 200 | `/sign-in?next=%2Fadmin%2Fblueprints` | 68 | 60 | 29 |
| `/admin/reliability` | 200 | `/sign-in?next=%2Fadmin%2Freliability` | 68 | 60 | 29 |
| `/admin/review-board` | 200 | `/sign-in?next=%2Fadmin%2Freview-board` | 68 | 60 | 29 |
| `/admin/community/reports` | 200 | `/sign-in?next=%2Fadmin%2Fcommunity%2Freports` | 68 | 60 | 29 |

## Baseline Quality Gates (Pre-Fix)

- **Typecheck (`tsc --noEmit`):** PASS (0 errors)
- **Lint (`eslint --quiet`):** FAIL (17 pre-existing React 19 compiler/hooks errors)
- **Unit tests (`vitest run`):** 52/54 suites passed (281 tests passed); 2 suites failed on `server-only` import (`tests/unit/reliability.test.ts`, `tests/unit/review-board.test.ts`)
- **Environment note:** `GEMINI_API_KEY` is empty in `.env.local` — live Gemini AI calls cannot run without a key; fallback/mocked paths are audited directly.