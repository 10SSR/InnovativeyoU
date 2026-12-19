import { test, expect, type Page } from "@playwright/test";

async function dragHandle(
  page: Page,
  testId: string,
  dx: number,
  dy: number
): Promise<void> {
  const handle = page.getByTestId(testId);
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  if (!box) throw new Error(`Missing boundingBox for ${testId}`);
  const startX = box.x + box.width / 2;
  const startY = box.y + box.height / 2;

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  await page.mouse.move(startX + dx, startY + dy, { steps: 10 });
  await page.mouse.up();
}

test.describe("Floating AI Panel", () => {
  test("1-3: resize by dragging top-left corner, clamp to max and min", async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const launcher = page.getByTestId("ai-launcher-btn");
    await launcher.click();

    const panel = page.getByTestId("ai-floating-panel");
    await expect(panel).toBeVisible();

    const initial = await panel.boundingBox();
    expect(initial).not.toBeNull();

    // 1. Drag top-left corner up and left by 200px
    await dragHandle(page, "panel-resize-nw", -200, -200);
    const enlarged = await panel.boundingBox();
    expect(enlarged).not.toBeNull();
    expect(enlarged!.width).toBeGreaterThanOrEqual(initial!.width + 185);
    expect(enlarged!.height).toBeGreaterThanOrEqual(initial!.height + 185);
    expect(enlarged!.x).toBeGreaterThanOrEqual(16);
    expect(enlarged!.y).toBeGreaterThanOrEqual(16);

    // 2. Drag past the viewport edge -> stops at maximum (16px margin)
    await dragHandle(page, "panel-resize-nw", -2000, -2000);
    const maxed = await panel.boundingBox();
    expect(maxed).not.toBeNull();
    expect(maxed!.x).toBeGreaterThanOrEqual(15);
    expect(maxed!.y).toBeGreaterThanOrEqual(15);
    expect(maxed!.width).toBeLessThanOrEqual(1280 - 32 + 1);

    // Input bar visible at maximum size
    const input = panel.getByPlaceholder("Ask about wiring, BOMs, code, or compatibility...");
    await expect(input).toBeVisible();

    // 3. Drag smaller than minimum -> stops at 360x420
    await dragHandle(page, "panel-resize-nw", 2000, 2000);
    const minned = await panel.boundingBox();
    expect(minned).not.toBeNull();
    expect(Math.round(minned!.width)).toBe(360);
    expect(Math.round(minned!.height)).toBe(420);

    // Input bar visible at minimum size
    await expect(input).toBeVisible();
    const inputBox = await input.boundingBox();
    expect(inputBox!.y + inputBox!.height).toBeLessThanOrEqual(minned!.y + minned!.height);

    expect(consoleErrors).toEqual([]);
  });

  test("4-6: maximize/restore, double-click header vs button, Esc behavior", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await page.getByTestId("ai-launcher-btn").click();
    const panel = page.getByTestId("ai-floating-panel");
    await expect(panel).toBeVisible();

    const beforeMax = await panel.boundingBox();

    // 4. Click Maximize -> fills viewport with 12px margin
    const maxBtn = page.getByTestId("ai-maximize-btn");
    await maxBtn.click();
    await expect(panel).toHaveAttribute("data-maximized", "true");
    await expect(async () => {
      const maximizedBox = await panel.boundingBox();
      expect(Math.round(maximizedBox!.x)).toBe(12);
      expect(Math.round(maximizedBox!.y)).toBe(12);
      expect(Math.round(maximizedBox!.width)).toBe(1280 - 24);
      expect(Math.round(maximizedBox!.height)).toBe(800 - 24);
    }).toPass();

    // Input bar visible when maximized
    const input = panel.getByPlaceholder("Ask about wiring, BOMs, code, or compatibility...");
    await expect(input).toBeVisible();

    // Click Restore -> returns to previous size
    await maxBtn.click();
    await expect(panel).toHaveAttribute("data-maximized", "false");
    await expect(async () => {
      const restoredBox = await panel.boundingBox();
      expect(Math.round(restoredBox!.width)).toBe(Math.round(beforeMax!.width));
      expect(Math.round(restoredBox!.height)).toBe(Math.round(beforeMax!.height));
    }).toPass();

    // 5. Double-click header toggles maximize
    const headerTitle = panel.getByText("Ask InnovativeyoU AI", { exact: true });
    await headerTitle.dblclick();
    await expect(panel).toHaveAttribute("data-maximized", "true");
    await headerTitle.dblclick();
    await expect(panel).toHaveAttribute("data-maximized", "false");

    // Double-click a header button does NOT toggle maximize
    await page.getByTestId("ai-minimize-btn").dblclick();
    // Minimize hid it; reopen and verify it did not maximize
    await page.getByTestId("ai-launcher-btn").click();
    await expect(panel).toHaveAttribute("data-maximized", "false");

    // 6. Esc when maximized restores, Esc again closes
    await maxBtn.click();
    await expect(panel).toHaveAttribute("data-maximized", "true");
    await page.keyboard.press("Escape");
    await expect(panel).toHaveAttribute("data-maximized", "false");
    await expect(panel).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
  });

  test("7: minimize preserves draft/messages and size", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await page.getByTestId("ai-launcher-btn").click();
    const panel = page.getByTestId("ai-floating-panel");
    await dragHandle(page, "panel-resize-nw", -120, -100);
    const resizedBox = await panel.boundingBox();

    const input = panel.getByPlaceholder("Ask about wiring, BOMs, code, or compatibility...");
    await input.fill("ESP32 wiring check");

    await page.getByTestId("ai-minimize-btn").click();
    await expect(panel).toBeHidden();
    await expect(page.getByTestId("ai-launcher-btn")).toBeVisible();

    await page.getByTestId("ai-launcher-btn").click();
    await expect(panel).toBeVisible();
    await expect(input).toHaveValue("ESP32 wiring check");

    const reopenedBox = await panel.boundingBox();
    expect(Math.round(reopenedBox!.width)).toBe(Math.round(resizedBox!.width));
    expect(Math.round(reopenedBox!.height)).toBe(Math.round(resizedBox!.height));
  });

  test("8: localStorage persistence and graceful fallback when blocked", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await page.getByTestId("ai-launcher-btn").click();
    const panel = page.getByTestId("ai-floating-panel");
    await dragHandle(page, "panel-resize-nw", -150, -120);
    const savedBox = await panel.boundingBox();

    // Reload and verify restored size
    await page.reload();
    await page.getByTestId("ai-launcher-btn").click();
    const restoredBox = await panel.boundingBox();
    expect(Math.round(restoredBox!.width)).toBe(Math.round(savedBox!.width));
    expect(Math.round(restoredBox!.height)).toBe(Math.round(savedBox!.height));

    // Block localStorage and verify default size, no console.error
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    await page.addInitScript(() => {
      const origGet = Storage.prototype.getItem;
      const origSet = Storage.prototype.setItem;
      Storage.prototype.getItem = function (key: string) {
        if (key === "iyu.aiPanel.v1") {
          throw new DOMException("Blocked", "SecurityError");
        }
        return origGet.call(this, key);
      };
      Storage.prototype.setItem = function (key: string, value: string) {
        if (key === "iyu.aiPanel.v1") {
          throw new DOMException("Blocked", "SecurityError");
        }
        return origSet.call(this, key, value);
      };
    });
    await page.goto("/");
    await page.getByTestId("ai-launcher-btn").click();
    await expect(panel).toBeVisible();
    const fallbackBox = await panel.boundingBox();
    expect(Math.round(fallbackBox!.width)).toBe(460);
    expect(Math.round(fallbackBox!.height)).toBe(430);
    expect(errors).toEqual([]);
  });

  test("9: window resize smaller re-clamps open panel inside viewport", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await page.getByTestId("ai-launcher-btn").click();
    const panel = page.getByTestId("ai-floating-panel");
    await dragHandle(page, "panel-resize-nw", -400, -250);

    // Shrink browser viewport
    await page.setViewportSize({ width: 700, height: 550 });
    await expect(async () => {
      const clamped = await panel.boundingBox();
      expect(clamped).not.toBeNull();
      expect(clamped!.x).toBeGreaterThanOrEqual(15);
      expect(clamped!.y).toBeGreaterThanOrEqual(15);
      expect(clamped!.width).toBeLessThanOrEqual(700 - 32 + 1);
      expect(clamped!.height).toBeLessThanOrEqual(550 - 72 - 16 + 1);
    }).toPass();
  });

  test("10-11: mobile 390px full-screen sheet, no resize handles, no maximize", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    await page.getByTestId("ai-launcher-btn").click();
    const panel = page.getByTestId("ai-floating-panel");
    await expect(panel).toBeVisible();

    const box = await panel.boundingBox();
    expect(Math.round(box!.x)).toBe(0);
    expect(Math.round(box!.y)).toBe(0);
    expect(Math.round(box!.width)).toBe(390);
    expect(Math.round(box!.height)).toBe(844);

    await expect(page.getByTestId("panel-resize-nw")).toHaveCount(0);
    await expect(page.getByTestId("ai-maximize-btn")).toHaveCount(0);

    const input = panel.getByPlaceholder("Ask about wiring, BOMs, code, or compatibility...");
    await expect(input).toBeVisible();
    const inputBox = await input.boundingBox();
    expect(inputBox!.y + inputBox!.height).toBeLessThanOrEqual(844);
  });

  test("12-13: no horizontal scroll at 1280, 1536, 390 and CookieNotice is not clipped", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text());
    });

    for (const vp of [
      { width: 1280, height: 800 },
      { width: 1536, height: 864 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `No horizontal scroll at ${vp.width}px`).toBe(false);
    }

    // Verify CookieNotice at 1280px is completely clear of the sidebar and dismissible
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");
    await expect(page.getByTestId("sidebar-nav")).toBeVisible();
    const cookieRegion = page.getByRole("region", { name: "Cookie consent" });
    await expect(cookieRegion).toBeVisible();
    const cookieBox = await cookieRegion.boundingBox();
    const sidebarBox = await page.locator("#site-sidebar").boundingBox();
    expect(cookieBox!.x).toBeGreaterThanOrEqual(sidebarBox!.x + sidebarBox!.width);

    await cookieRegion.getByRole("button", { name: "Accept" }).click();
    await expect(cookieRegion).toBeHidden();
    expect(consoleErrors).toEqual([]);
  });
});
