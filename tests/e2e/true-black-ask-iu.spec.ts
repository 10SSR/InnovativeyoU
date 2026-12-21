import { test, expect } from "@playwright/test";

const DARK_PAGES = ["/", "/shop", "/kits", "/contact", "/cart", "/ai"];
const OLD_NAVY_RGBS = new Set([
  "rgb(10, 15, 28)", // #0a0f1c
  "rgb(14, 21, 38)", // #0e1526
  "rgb(20, 28, 47)", // #141c2f
  "rgb(18, 26, 46)", // #121a2e
  "rgb(24, 35, 61)", // #18233d
  "rgb(18, 26, 45)", // #121a2d
]);

test.describe("True-black dark mode & Ask IU launcher", () => {
  test("1. Dark mode body is rgb(0, 0, 0), neutral surfaces <=6 RGB spread, no old navy", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const route of DARK_PAGES) {
      await page.goto(route, { waitUntil: "load" });
      await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");
      await page.waitForTimeout(250);

      const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      expect(bodyBg, `body background on ${route}`).toBe("rgb(0, 0, 0)");

      const violations = await page.evaluate((oldNavyList) => {
        const oldSet = new Set(oldNavyList);
        const issues: string[] = [];
        const els = document.querySelectorAll("*");
        for (const el of els) {
          const tag = el.tagName.toLowerCase();
          if (["img", "svg", "video", "canvas"].includes(tag)) continue;
          if (el.closest("[data-allow-colour]")) continue;

          const style = getComputedStyle(el);
          if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
            continue;
          }

          const bg = style.backgroundColor;
          if (oldSet.has(bg)) {
            issues.push(`Old navy bg ${bg} on <${tag} class="${el.className}">`);
          }

          const rect = el.getBoundingClientRect();
          if (rect.width <= 100 || rect.height <= 100) continue;

          const match = bg.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)$/);
          if (!match) continue;
          const r = Number(match[1]);
          const g = Number(match[2]);
          const b = Number(match[3]);
          const a = match[4] !== undefined ? Number(match[4]) : 1;
          if (a === 0) continue;

          const spread = Math.max(r, g, b) - Math.min(r, g, b);
          if (spread > 6) {
            issues.push(
              `Non-neutral bg ${bg} (spread=${spread}) on ${Math.round(rect.width)}x${Math.round(
                rect.height
              )} <${tag} class="${String(el.className).slice(0, 60)}">`
            );
          }
        }
        return issues;
      }, Array.from(OLD_NAVY_RGBS));

      expect(violations, `Neutral surface scan on ${route}`).toEqual([]);
    }
  });

  test("2. No cyan or blue interface buttons in dark mode (/contact Send Message)", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/contact");

    const sendBtn = page.getByRole("button", { name: "Send Message" });
    await expect(sendBtn).toBeVisible();
    const styles = await sendBtn.evaluate((el) => {
      const cs = getComputedStyle(el);
      return { bg: cs.backgroundColor, color: cs.color };
    });
    expect(styles.bg).toBe("rgb(245, 245, 245)");
    expect(styles.color).toBe("rgb(10, 10, 10)");
  });

  test("3. Light mode stays unchanged except Ask IU launcher", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 1280, height: 800 });

    await page.goto("/contact");
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "light");
    const sendBtn = page.getByRole("button", { name: "Send Message" });
    const btnBg = await sendBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
    // Light mode --primary is #4f6ef7 = rgb(79, 110, 247)
    expect(btnBg).toBe("rgb(79, 110, 247)");
  });

  test("4-5. Launcher text, aria-label, panel title, and theme colours without reload", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const launcher = page.getByTestId("ask-iu-launcher");
    await expect(launcher).toBeVisible();
    await expect(launcher).toHaveText("Ask IU");
    await expect(launcher).toHaveAttribute("aria-label", "Open Ask IU assistant");

    // Light mode colours: #0f1b33 bg, #ffffff text
    await expect(launcher).toHaveCSS("background-color", "rgb(15, 27, 51)");
    await expect(launcher).toHaveCSS("color", "rgb(255, 255, 255)");

    // Switch to dark without reload
    await page.locator("header").getByTestId("theme-switch").getByTestId("theme-dark").click();
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");

    await expect(launcher).toHaveCSS("background-color", "rgb(245, 245, 245)");
    await expect(launcher).toHaveCSS("color", "rgb(10, 10, 10)");

    // Open panel and verify title
    await launcher.click();
    const panel = page.getByTestId("ai-floating-panel");
    await expect(panel).toBeVisible();
    await expect(panel.getByText("Ask IU", { exact: true })).toBeVisible();
    await expect(
      panel.getByText("Grounded in real catalogue & compatibility rules")
    ).toBeVisible();
  });

  test("6-7. Keyboard navigation, open hides launcher, minimize brings it back", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const launcher = page.getByTestId("ask-iu-launcher");
    await expect(launcher).toBeVisible();

    // Tab until launcher is focused (or focus and verify it is reachable in tab order)
    await launcher.focus();
    await expect(launcher).toBeFocused();

    await page.keyboard.press("Enter");
    const panel = page.getByTestId("ai-floating-panel");
    await expect(panel).toBeVisible();
    await expect(launcher).toBeHidden();

    // Esc closes and returns focus to launcher
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(launcher).toBeVisible();
    await expect(launcher).toBeFocused();

    // Space opens, minimize brings launcher back
    await page.keyboard.press("Space");
    await expect(panel).toBeVisible();
    await expect(launcher).toBeHidden();

    await page.getByTestId("ai-minimize-btn").click();
    await expect(panel).toBeHidden();
    await expect(launcher).toBeVisible();
    await expect(launcher).toBeFocused();
  });

  test("8-9. 390, 1280, 1536px: no overflow, >=44x44 touch target, footer clear of launcher, no console errors", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") consoleErrors.push(m.text());
    });

    for (const vp of [
      { width: 390, height: 844 },
      { width: 1280, height: 800 },
      { width: 1536, height: 864 },
    ]) {
      await page.setViewportSize(vp);
      await page.goto("/contact");

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `No horizontal scroll at ${vp.width}px`).toBe(false);

      const launcher = page.getByTestId("ask-iu-launcher");
      await expect(launcher).toBeVisible();
      await expect(launcher).toContainText("Ask IU");

      const launcherBox = await launcher.boundingBox();
      expect(launcherBox).not.toBeNull();
      expect(launcherBox!.width).toBeGreaterThanOrEqual(44);
      expect(launcherBox!.height).toBeGreaterThanOrEqual(44);

      // Scroll to bottom and verify last line of footer text does not overlap launcher
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(100);

      const safetyNote = page.getByText(/Safety note: Always verify electrical ratings/);
      await expect(safetyNote).toBeVisible();
      const safetyBox = await safetyNote.boundingBox();
      expect(safetyBox).not.toBeNull();

      const freshLauncherBox = await launcher.boundingBox();
      expect(safetyBox!.y + safetyBox!.height).toBeLessThanOrEqual(freshLauncherBox!.y);
    }

    expect(consoleErrors).toEqual([]);
  });
});
