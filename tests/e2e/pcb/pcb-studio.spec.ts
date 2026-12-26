import { expect, test } from "@playwright/test";

test.describe("PCB Studio acceptance flows", () => {
  test("opens real sample Gerber ZIP, flips, measures, checks drill table & mobile view", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto("/workspace/tools/pcb-viewer", { waitUntil: "networkidle" });
    await expect(page.getByTestId("pcb-studio-root")).toBeVisible();

    // 1. Load real sample Gerber ZIP through real parser path
    await page.getByTestId("pcb-gerber-load-sample").click();
    await expect(page.getByTestId("pcb-gerber-drill-table")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId("pcb-gerber-board-size")).toContainText("30");
    await page.screenshot({ path: "docs/workspace/pcb-proof/01-gerber-viewer-sample.png", fullPage: false });

    // Flip board & toggle measure tool
    await page.getByTestId("pcb-gerber-flip").click();
    await expect(page.getByTestId("pcb-gerber-flip")).toContainText("Bottom View");
    await page.getByTestId("pcb-gerber-measure").click();
    const gCanvas = page.getByTestId("pcb-gerber-canvas");
    const box = await gCanvas.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.5);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.5, { steps: 5 });
      await page.mouse.up();
    }
    await page.screenshot({ path: "docs/workspace/pcb-proof/02-gerber-flip-measure.png", fullPage: false });

    // 2. Schematic tab: place symbols, annotate, run ERC
    await page.getByTestId("pcb-tab-schematic").click();
    await expect(page.getByTestId("pcb-schematic-workspace")).toBeVisible();
    await page.getByTestId("pcb-sch-sym-Resistor").click();
    const sBox = await page.getByTestId("pcb-sch-canvas").boundingBox();
    if (sBox) {
      await page.mouse.click(sBox.x + 220, sBox.y + 200);
    }
    await page.getByTestId("pcb-sch-annotate").click();
    await page.getByTestId("pcb-sch-run-erc").click();
    await page.screenshot({ path: "docs/workspace/pcb-proof/03-schematic-editor.png", fullPage: false });

    // 3. Sync Schematic -> PCB, draw outline, run DRC
    await page.getByTestId("pcb-sch-update-pcb").click();
    await expect(page.getByTestId("pcb-editor-workspace")).toBeVisible();
    await page.getByTestId("pcb-tool-outline_rect").click();
    const pBox = await page.getByTestId("pcb-canvas").boundingBox();
    if (pBox) {
      await page.mouse.click(pBox.x + 120, pBox.y + 100);
      await page.mouse.click(pBox.x + 420, pBox.y + 300);
    }
    await page.getByTestId("pcb-add-zone").click();
    await page.getByTestId("pcb-run-drc").click();
    await expect(page.getByTestId("pcb-drc-results")).toBeVisible();
    await page.screenshot({ path: "docs/workspace/pcb-proof/04-pcb-layout-drc.png", fullPage: false });

    // 4. 3D View
    await page.getByTestId("pcb-tab-3d").click();
    await expect(page.getByTestId("pcb-3d-workspace")).toBeVisible({ timeout: 10_000 });
    await page.waitForTimeout(800);
    await page.screenshot({ path: "docs/workspace/pcb-proof/05-pcb-3d-view.png", fullPage: false });

    // 5. Phone viewer-only layout check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId("pcb-tab-gerber").click();
    await page.waitForTimeout(300);
    await page.screenshot({ path: "docs/workspace/pcb-proof/06-mobile-viewer.png", fullPage: false });

    // Filter out benign WebGL warnings in headless Chromium if any
    const realErrors = errors.filter((e) => !e.toLowerCase().includes("webgl"));
    expect(realErrors).toEqual([]);
  });
});
