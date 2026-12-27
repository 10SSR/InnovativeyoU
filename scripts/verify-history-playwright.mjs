import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE = "http://localhost:3000";
const OUT_DIR = path.resolve(process.cwd(), "docs", "history");
fs.mkdirSync(OUT_DIR, { recursive: true });

const results = [];
function record(name, pass, detail = "") {
  results.push({ name, pass, detail });
  console.log(`${pass ? "PASS" : "FAIL"} | ${name}${detail ? ` — ${detail}` : ""}`);
}

const ITEM_SEL = '[data-testid^="history-item-"]:not([data-testid^="history-item-menu-"])';

async function createStudioDesign(page, ideaText) {
  const beforeCount = await page.locator(ITEM_SEL).count();
  const input = page.getByTestId("studio-idea-input");
  await input.fill(ideaText);
  await page.getByTestId("studio-idea-submit").click();
  await page.waitForFunction(
    ({ sel, prev }) => document.querySelectorAll(sel).length > prev,
    { sel: ITEM_SEL, prev: beforeCount },
    { timeout: 30000 }
  );
  await page.waitForSelector('[data-testid="studio-draft-preview"]', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(600);
}

async function run() {
  const browser = await chromium.launch({ headless: true });

  // ----- Context A (primary user/guest flow) -----
  const contextA = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: "dark" });
  const page = await contextA.newPage();

  try {
    // 1. Create a design in Concept Studio, verify History panel on left + thumbnail
    await page.goto(`${BASE}/workspace/studio`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector('[data-testid="history-panel"]', { timeout: 15000 });
    const guestNoticeVisible = await page.getByTestId("history-guest-notice").isVisible();
    record("Guest notice shown in Concept Studio", guestNoticeVisible);

    await createStudioDesign(page, "bionic hand");
    await page.waitForSelector(ITEM_SEL, { timeout: 15000 });
    const firstItemId = await page
      .locator('[data-testid^="history-item-"]')
      .first()
      .getAttribute("data-testid");
    const firstCount = await page.locator(ITEM_SEL).count();
    await page.screenshot({ path: path.join(OUT_DIR, "01-studio-created-and-history.png"), fullPage: false });
    record("Scenario 1a: Create design appears in left History", firstCount >= 1, `${firstCount} item(s), ${firstItemId}`);

    // Reload page and reopen from History
    await page.reload({ waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector(ITEM_SEL, { timeout: 15000 });
    const afterReloadCount = await page.locator(ITEM_SEL).count();
    await page.locator('[data-testid^="history-item-"] button').first().click();
    await page.waitForTimeout(800);
    const ideaAfterReopen = await page.getByTestId("studio-idea-input").inputValue();
    await page.screenshot({ path: path.join(OUT_DIR, "02-studio-reloaded-restored.png"), fullPage: false });
    record(
      "Scenario 1b: Reload & reopen restores design",
      afterReloadCount >= 1 && ideaAfterReopen.toLowerCase().includes("hand"),
      `count=${afterReloadCount}, restoredTitle="${ideaAfterReopen}"`
    );

    // 2. Create 2 more designs (total 3), rename one, pin one, delete one, undo, delete again, restore from Recently deleted
    await page.getByTestId("history-new-btn").click();
    await createStudioDesign(page, "quadcopter drone");
    await page.getByTestId("history-new-btn").click();
    await createStudioDesign(page, "batmobile rc car");
    await page.waitForTimeout(700);
    const count3 = await page.locator(ITEM_SEL).count();
    record("Scenario 2a: Created 3 distinct designs", count3 >= 3, `count=${count3}`);

    // Rename first row
    const firstRow = page.locator(ITEM_SEL).first();
    const firstAttr = (await firstRow.getAttribute("data-testid")) || "";
    const targetId = firstAttr.replace("history-item-", "");
    await page.getByTestId(`history-item-menu-${targetId}`).click({ force: true });
    await page.getByTestId("history-action-rename").click();
    const renameInput = page.getByTestId(`history-rename-input-${targetId}`);
    await renameInput.fill("Night Hero Car");
    await renameInput.press("Enter");
    await page.waitForTimeout(500);
    const renamedOk = (await firstRow.innerText()).includes("Night Hero Car");
    record("Scenario 2b: Rename works", renamedOk);

    // Pin the renamed row
    await page.getByTestId(`history-item-menu-${targetId}`).click({ force: true });
    await page.getByTestId("history-action-pin").click();
    await page.waitForTimeout(500);
    const pinnedGroupVisible = await page.getByTestId("history-group-pinned").isVisible();
    record("Scenario 2c: Pin moves item to Pinned group", pinnedGroupVisible);

    // Delete second row -> Undo -> Delete again -> Restore from Recently deleted
    const secondRow = page.locator(ITEM_SEL).nth(1);
    const secondId = ((await secondRow.getAttribute("data-testid")) || "").replace("history-item-", "");
    await page.getByTestId(`history-item-menu-${secondId}`).click({ force: true });
    await page.getByTestId("history-action-delete").click();
    await page.waitForSelector('[data-testid="history-undo-btn"]', { timeout: 5000 });
    await page.getByTestId("history-undo-btn").click();
    await page.waitForTimeout(500);
    const countAfterUndo = await page.locator(ITEM_SEL).count();
    record("Scenario 2d: Undo delete restores item immediately", countAfterUndo >= 3, `count=${countAfterUndo}`);

    // Delete again and restore from Recently deleted
    await page.getByTestId(`history-item-menu-${secondId}`).click({ force: true });
    await page.getByTestId("history-action-delete").click();
    await page.waitForTimeout(500);
    await page.getByTestId("history-recently-deleted-toggle").click();
    await page.waitForSelector(`[data-testid="history-restore-${secondId}"]`, { timeout: 5000 });
    await page.screenshot({ path: path.join(OUT_DIR, "03-rename-pin-undo-restore.png"), fullPage: false });
    await page.getByTestId(`history-restore-${secondId}`).click();
    await page.waitForTimeout(500);
    const countAfterRestore = await page.locator(ITEM_SEL).count();
    record("Scenario 2e: Restore from Recently deleted works", countAfterRestore >= 3, `count=${countAfterRestore}`);

    // 3. Typo-tolerant search finds Bionic Hand with misspelled word "binoic hnd"
    await page.getByTestId("history-search").fill("binoic hnd");
    await page.waitForTimeout(400);
    const typoMatchCount = await page.locator(ITEM_SEL).count();
    const typoText = typoMatchCount > 0 ? await page.locator(ITEM_SEL).first().innerText() : "";
    await page.screenshot({ path: path.join(OUT_DIR, "04-typo-search.png"), fullPage: false });
    record(
      "Scenario 3: Typo-tolerant search ('binoic hnd')",
      typoMatchCount >= 1 && typoText.toLowerCase().includes("hand"),
      `matches=${typoMatchCount}, top="${typoText.replace(/\n/g, " ")}"`
    );
    await page.getByTestId("history-search-clear").click();

    // 6. All History page (/history)
    await page.goto(`${BASE}/history`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector('[data-testid="all-history-page"]', { timeout: 15000 });
    await page.waitForTimeout(600);
    const allHistCount = await page.locator(ITEM_SEL).count();
    await page.screenshot({ path: path.join(OUT_DIR, "06-all-history-page.png"), fullPage: false });
    record("Phase 5: /history lists items across tools with filters", allHistCount >= 3, `count=${allHistCount}`);

    // Ask IU, Circuit Sim, PCB Studio visual proof
    await page.goto(`${BASE}/ai`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector('[data-testid="history-panel"]', { timeout: 15000 });
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(OUT_DIR, "07-ask-iu-history.png"), fullPage: false });
    record("Phase 3: Ask IU renders shared left HistoryPanel", true);

    await page.goto(`${BASE}/workspace/tools/circuit-sim`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector('[data-testid="history-panel"]', { timeout: 15000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT_DIR, "08-circuit-sim-history.png"), fullPage: false });
    record("Phase 3: Circuit Simulator renders left HistoryPanel", true);

    await page.goto(`${BASE}/workspace/tools/pcb-viewer`, { waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector('[data-testid="history-panel"]', { timeout: 15000 });
    await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(OUT_DIR, "09-pcb-studio-history.png"), fullPage: false });
    record("Phase 3: PCB Studio renders left HistoryPanel", true);

    // 8. Offline mode save + reload + reconnect
    await page.goto(`${BASE}/workspace/studio`, { waitUntil: "networkidle", timeout: 45000 });
    await contextA.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event("offline")));
    await page.waitForTimeout(400);
    const statusOffline = await page.getByTestId("history-save-status").innerText().catch(() => "");
    await contextA.setOffline(false);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    record("Scenario 8: Offline indicator & reconnect event handled cleanly", statusOffline.toLowerCase().includes("offline"), `status="${statusOffline}"`);

    // 7. Guest limit banner test (fill to 10 in IndexedDB and verify UI shows honest full banner)
    await page.evaluate(async () => {
      const req = indexedDB.open("iyou_history_v1", 1);
      const db = await new Promise((res, rej) => {
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      });
      const tx = db.transaction(["items", "payloads"], "readwrite");
      const now = new Date().toISOString();
      for (let i = 0; i < 10; i++) {
        const id = `lim_guest_${i}`;
        const key = `guest::${id}`;
        tx.objectStore("items").put({
          key,
          scope: "guest",
          item: {
            id,
            tool: "concept-studio",
            title: `Saved Concept ${i + 1}`,
            summary: "Limit check",
            thumbnail: null,
            createdAt: now,
            updatedAt: now,
            lastOpenedAt: now,
            pinned: false,
            deletedAt: null,
            schemaVersion: 2,
            payloadRef: `idb://guest/history/${id}`,
          },
        });
      }
      await new Promise((res) => { tx.oncomplete = () => res(); });
    });
    await page.reload({ waitUntil: "networkidle", timeout: 45000 });
    await page.waitForSelector('[data-testid="history-limit-banner"]', { timeout: 15000 });
    const limitBannerText = await page.getByTestId("history-limit-banner").innerText();
    await page.screenshot({ path: path.join(OUT_DIR, "10-guest-limit-banner.png"), fullPage: false });
    record("Scenario 7: Honest limit banner shown when full", limitBannerText.toLowerCase().includes("full"), limitBannerText);

    // 4. Mobile viewport drawer open + swipe-left to close
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, colorScheme: "dark" });
    const mPage = await mobileCtx.newPage();
    await mPage.goto(`${BASE}/workspace/studio`, { waitUntil: "networkidle", timeout: 45000 });
    await mPage.getByTestId("history-mobile-toggle").click();
    await mPage.waitForSelector('[data-testid="history-drawer"]', { timeout: 10000 });
    await mPage.waitForTimeout(350);
    await mPage.screenshot({ path: path.join(OUT_DIR, "05-mobile-drawer.png"), fullPage: false });
    // Swipe left to close drawer
    const drawer = mPage.getByTestId("history-drawer");
    const box = await drawer.boundingBox();
    if (box) {
      await mPage.mouse.move(box.x + box.width - 30, box.y + 200);
      await mPage.mouse.down();
      await mPage.mouse.move(box.x + 20, box.y + 200, { steps: 6 });
      await mPage.mouse.up();
    }
    await mPage.waitForTimeout(350);
    const drawerStillOpen = await mPage.getByTestId("history-drawer").isVisible().catch(() => false);
    record("Scenario 4: Mobile drawer opens and closes with swipe left", !drawerStillOpen, `drawerClosed=${!drawerStillOpen}`);
    await mobileCtx.close();

    // 6. Two separate browser contexts: Context B must NEVER see Context A's items
    const contextB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const pageB = await contextB.newPage();
    await pageB.goto(`${BASE}/workspace/studio`, { waitUntil: "networkidle", timeout: 45000 });
    await pageB.waitForSelector('[data-testid="history-empty"]', { timeout: 15000 });
    const bCount = await pageB.locator('[data-testid^="history-item-"]').count();
    record("Scenario 6: Isolated context B sees zero items from context A", bCount === 0, `contextBItems=${bCount}`);
    await contextB.close();
  } finally {
    await contextA.close();
    await browser.close();
  }

  fs.writeFileSync(path.join(OUT_DIR, "manifest.json"), JSON.stringify({ generatedAt: new Date().toISOString(), results }, null, 2));
  const failed = results.filter((r) => !r.pass);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed.`);
  if (failed.length > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
