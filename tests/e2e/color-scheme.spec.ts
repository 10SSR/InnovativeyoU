import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const SNAPSHOT_DIR = path.resolve("test-results/theme-snapshots");

test.describe("Dark Mode & Color Scheme", () => {
  test("1. Default is System and follows emulated colorScheme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");

    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "light");
  });

  test("2. Switching Light / Dark / System updates DOM, cookie, localStorage and persists across reload", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const topSwitch = page.locator("header").getByTestId("theme-switch");
    await expect(topSwitch).toBeVisible();

    await topSwitch.getByTestId("theme-dark").click();
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");
    expect(await page.evaluate(() => localStorage.getItem("iyu-color-scheme"))).toBe("dark");
    expect(await page.evaluate(() => document.cookie)).toContain("iyu-color-scheme=dark");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");

    await topSwitch.getByTestId("theme-light").click();
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "light");
    expect(await page.evaluate(() => localStorage.getItem("iyu-color-scheme"))).toBe("light");
    expect(await page.evaluate(() => document.cookie)).toContain("iyu-color-scheme=light");

    await topSwitch.getByTestId("theme-system").click();
    expect(await page.evaluate(() => localStorage.getItem("iyu-color-scheme"))).toBe("system");
  });

  test("3. No flash on load with throttled CPU and saved Dark choice", async ({
    page,
    context,
  }) => {
    await context.addCookies([
      {
        name: "iyu-color-scheme",
        value: "dark",
        domain: "localhost",
        path: "/",
      },
    ]);

    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });

    let schemeAtDomContentLoaded: string | null = null;
    await page.addInitScript(() => {
      document.addEventListener("DOMContentLoaded", () => {
        (window as unknown as { __schemeAtDCL?: string | null }).__schemeAtDCL =
          document.documentElement.getAttribute("data-color-scheme");
      });
    });

    await page.goto("/", { waitUntil: "domcontentloaded" });
    schemeAtDomContentLoaded = await page.evaluate(
      () => (window as unknown as { __schemeAtDCL?: string | null }).__schemeAtDCL ?? null
    );

    expect(schemeAtDomContentLoaded).toBe("dark");
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  });

  test("4. System mode updates live when OS scheme changes without reload", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "light");

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");

    await page.emulateMedia({ colorScheme: "light" });
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "light");
  });

  test("6. Logo swaps cleanly between logo.light.svg and logo.dark.svg with no network errors", async ({
    page,
  }) => {
    const failedRequests: string[] = [];
    page.on("response", (res) => {
      if (res.url().includes("logo.") && res.status() >= 400) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");

    const sidebarBrand = page.locator("aside").getByTestId("brand");
    await expect(sidebarBrand.locator(".iyu-logo-light")).toBeVisible();
    await expect(sidebarBrand.locator(".iyu-logo-dark")).toBeHidden();
    await expect(sidebarBrand.locator(".iyu-logo-light")).toHaveAttribute(
      "src",
      "/images/logo.light.svg"
    );

    await page.locator("header").getByTestId("theme-switch").getByTestId("theme-dark").click();
    await expect(sidebarBrand.locator(".iyu-logo-dark")).toBeVisible();
    await expect(sidebarBrand.locator(".iyu-logo-light")).toBeHidden();
    await expect(sidebarBrand.locator(".iyu-logo-dark")).toHaveAttribute(
      "src",
      "/images/logo.dark.svg"
    );

    expect(failedRequests).toEqual([]);
  });

  test("10. Keyboard accessibility and ARIA roles for theme switcher", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");

    const topSwitch = page.locator("header").getByTestId("theme-switch");
    await expect(topSwitch).toHaveAttribute("role", "radiogroup");
    await expect(topSwitch).toHaveAttribute("aria-label", "Colour theme");

    const systemBtn = topSwitch.getByTestId("theme-system");
    await expect(systemBtn).toHaveAttribute("role", "radio");
    await expect(systemBtn).toHaveAttribute("aria-checked", "true");

    await systemBtn.focus();
    await page.keyboard.press("ArrowRight");
    await expect(topSwitch.getByTestId("theme-light")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "light");

    await page.keyboard.press("ArrowRight");
    await expect(topSwitch.getByTestId("theme-dark")).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("html")).toHaveAttribute("data-color-scheme", "dark");
  });

  test("11. No console errors, hydration warnings, or horizontal overflow at 390, 1280, 1536 px", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error" || msg.text().toLowerCase().includes("hydration")) {
        consoleErrors.push(msg.text());
      }
    });

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      for (const width of [390, 1280, 1536]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto("/");
        await expect(page.locator("html")).toHaveAttribute("data-color-scheme", scheme);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(overflow, `Horizontal overflow at ${width}px in ${scheme} mode`).toBe(false);
      }
    }

    expect(consoleErrors).toEqual([]);
  });

  test("9. Visual snapshots (light & dark) across key pages and overlays", async ({ page }) => {
    fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
    await page.setViewportSize({ width: 1280, height: 800 });

    const routes: [string, string][] = [
      ["home", "/"],
      ["shop", "/shop"],
      ["kits", "/kits"],
      ["cart", "/cart"],
      ["admin-signin", "/admin"],
    ];

    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });

      for (const [name, url] of routes) {
        await page.goto(url);
        await expect(page.locator("html")).toHaveAttribute("data-color-scheme", scheme);
        await page.waitForLoadState("networkidle").catch(() => {});
        await page.screenshot({
          path: path.join(SNAPSHOT_DIR, `${name}-${scheme}.png`),
          fullPage: false,
        });
      }

      // Sign-in modal + error state
      await page.goto("/");
      await page.getByTestId("signin-button").click();
      await expect(page.getByTestId("signin-modal")).toBeVisible();
      await page.screenshot({
        path: path.join(SNAPSHOT_DIR, `modal-signin-${scheme}.png`),
      });
      await page.keyboard.press("Escape");

      // AI panel (normal & maximized)
      const launcher = page.getByTestId("ai-launcher");
      if (await launcher.isVisible().catch(() => false)) {
        await launcher.click();
        await page.waitForTimeout(200);
        await page.screenshot({
          path: path.join(SNAPSHOT_DIR, `ai-panel-${scheme}.png`),
        });
      }
    }
  });
});
