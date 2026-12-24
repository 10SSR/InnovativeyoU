import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WIDTHS = [
  { w: 360, h: 780 },
  { w: 390, h: 844 },
  { w: 430, h: 932 },
];

const SCHEMES: ("light" | "dark")[] = ["light", "dark"];
const OUT_DIR = path.resolve("test-results/mobile-ui-step1");

test.beforeAll(() => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
});

async function setColorScheme(page: import("@playwright/test").Page, scheme: "light" | "dark") {
  await page.evaluate((s) => {
    document.cookie = `iyu-color-scheme=${s}; path=/; max-age=31536000`;
    localStorage.setItem("iyu-color-scheme", s);
    document.documentElement.setAttribute("data-color-scheme", s);
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(s);
  }, scheme);
}

test.describe("Community Mobile UI — Step 1 (Shell)", () => {
  for (const { w, h } of WIDTHS) {
    for (const scheme of SCHEMES) {
      test(`renders 5-tab bar, slim topbar, no global hamburger, no horizontal scroll (${w}px ${scheme})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: w, height: h });
        await page.goto("/community");
        await setColorScheme(page, scheme);
        await page.evaluate(() => {
          localStorage.setItem("iyou-cookie-consent", "essential");
        });
        await page.reload({ waitUntil: "domcontentloaded" });
        await setColorScheme(page, scheme);
        await page.waitForTimeout(250);

        // 5-tab bottom bar visible
        const tabbar = page.getByTestId("community-m-tabbar");
        await expect(tabbar).toBeVisible();
        await expect(page.getByTestId("community-m-tab-home")).toHaveAttribute(
          "data-active",
          "true"
        );
        await expect(page.getByTestId("community-m-tab-explore")).toBeVisible();
        await expect(page.getByTestId("community-m-tab-create")).toBeVisible();
        await expect(page.getByTestId("community-m-tab-demos")).toBeVisible();
        await expect(page.getByTestId("community-m-tab-profile")).toBeVisible();

        // Slim 48px Home top bar visible; global hamburger hidden
        await expect(page.getByTestId("community-m-topbar-home")).toBeVisible();
        await expect(page.getByTestId("community-m-logo-switcher")).toBeVisible();
        await expect(page.getByTestId("community-m-notifications")).toBeVisible();
        await expect(page.getByTestId("community-m-messages")).toBeVisible();
        await expect(page.getByTestId("menu-toggle")).toBeHidden();

        // Stories row hidden on mobile until Phase 2
        await expect(page.getByTestId("community-stories-your-story")).toBeHidden();

        // Minimum 44px tap targets
        for (const tid of [
          "community-m-tab-home",
          "community-m-tab-explore",
          "community-m-tab-create",
          "community-m-tab-demos",
          "community-m-tab-profile",
        ]) {
          const box = await page.getByTestId(tid).boundingBox();
          expect(box).not.toBeNull();
          expect(box!.width).toBeGreaterThanOrEqual(44);
          expect(box!.height).toBeGreaterThanOrEqual(44);
        }

        // No horizontal scroll
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(hasOverflow).toBe(false);

        await page.screenshot({
          path: path.join(OUT_DIR, `home-${w}-${scheme}.png`),
          fullPage: false,
        });
      });
    }
  }

  test("active tab updates per route and Create opens a sheet (not a route) hiding the bar", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/community/explore");
    await page.evaluate(() => localStorage.setItem("iyou-cookie-consent", "essential"));
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("community-m-tab-explore")).toHaveAttribute(
      "data-active",
      "true"
    );
    await expect(page.getByTestId("community-m-topbar-explore")).toBeVisible();

    await page.getByTestId("community-m-tab-demos").click();
    await expect(page).toHaveURL(/\/community\/demos/);
    await expect(page.getByTestId("community-m-tab-demos")).toHaveAttribute(
      "data-active",
      "true"
    );
    await expect(page.getByTestId("community-m-topbar-inner")).toBeVisible();

    // Create opens a modal sheet, does NOT navigate, and hides the bottom tab bar
    await page.getByTestId("community-m-tab-create").click();
    await expect(page).toHaveURL(/\/community\/demos/);
    await expect(page.getByTestId("community-create-modal")).toBeVisible();
    await expect(page.getByTestId("community-m-tabbar")).toBeHidden();

    await page.getByTestId("community-create-close").click();
    await expect(page.getByTestId("community-create-modal")).toBeHidden();
    await expect(page.getByTestId("community-m-tabbar")).toBeVisible();
  });

  test("inner page renders back arrow and title", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/community/qa");
    await expect(page.getByTestId("community-m-topbar-inner")).toBeVisible();
    await expect(page.getByTestId("community-m-back")).toBeVisible();
    await expect(page.getByTestId("community-m-title")).toHaveText("Q&A");
  });
});
