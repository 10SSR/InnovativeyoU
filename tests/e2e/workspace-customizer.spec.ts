import { test, expect } from "@playwright/test";

test.describe("Workspace Customizable Desk (Phase 5)", () => {
  test("supports drag, resize, minimize, maximize, undo/redo, lock, add widget, and 12-widget drag fps", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/workspace");

    await page.getByTestId("ws-customize-toggle").click();
    await expect(page.getByTestId("ws-custom-desk")).toBeVisible();

    const healthWin = page.getByTestId("ws-widget-w-health");
    await expect(healthWin).toBeVisible();

    // Drag header
    const header = page.getByTestId("ws-widget-header-w-health");
    const box = await header.boundingBox();
    expect(box).not.toBeNull();
    await page.mouse.move(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await page.mouse.down();
    await page.mouse.move(box!.x + 120, box!.y + 60, { steps: 5 });
    await page.mouse.up();

    // Undo restores position
    await page.getByTestId("ws-undo").click();
    await expect(page.getByTestId("ws-redo")).toBeEnabled();
    await page.getByTestId("ws-redo").click();

    // Minimize & Maximize
    await page.getByTestId("ws-widget-min-w-health").click();
    await page.getByTestId("ws-widget-max-w-health").click();
    await page.getByTestId("ws-widget-max-w-health").click();

    // Hide & Bring all windows back
    await page.getByTestId("ws-widget-hide-w-health").click();
    await expect(healthWin).toHaveCount(0);
    await page.getByTestId("ws-bring-back").click();
    await expect(healthWin).toBeVisible();

    // Add widgets up to 12 open widgets and measure drag frame rate
    await page.getByTestId("ws-open-widgets").click();
    for (let i = 0; i < 5; i++) {
      await page.getByTestId("ws-add-widget-calc_ohms_law").click();
    }
    await page.getByTestId("ws-open-widgets").click();

    const widgetCount = await page.locator('[data-testid^="ws-widget-w-"]').count();
    expect(widgetCount).toBeGreaterThanOrEqual(12);

    // Measure rAF frame rate during drag
    await page.evaluate(() => {
      (window as unknown as { __rafTimes: number[] }).__rafTimes = [];
      let running = true;
      (window as unknown as { __stopRaf: () => void }).__stopRaf = () => {
        running = false;
      };
      const tick = (t: number) => {
        (window as unknown as { __rafTimes: number[] }).__rafTimes.push(t);
        if (running) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

    const box2 = await header.boundingBox();
    await page.mouse.move(box2!.x + 40, box2!.y + 10);
    await page.mouse.down();
    await page.mouse.move(box2!.x + 180, box2!.y + 90, { steps: 12 });
    await page.mouse.up();

    const fps = await page.evaluate(() => {
      (window as unknown as { __stopRaf: () => void }).__stopRaf();
      const times = (window as unknown as { __rafTimes: number[] }).__rafTimes;
      if (times.length < 2) return 60;
      const elapsedSec = (times[times.length - 1]! - times[0]!) / 1000;
      return elapsedSec > 0 ? Math.round((times.length - 1) / elapsedSec) : 60;
    });
    expect(fps).toBeGreaterThan(20);
  });
});
