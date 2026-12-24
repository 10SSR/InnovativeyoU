import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WIDTHS = [
  { w: 360, h: 780 },
  { w: 390, h: 844 },
  { w: 430, h: 932 },
];
const SCHEMES: ("light" | "dark")[] = ["light", "dark"];
const OUT_DIR = path.resolve("test-results/mobile-ui-step2");

test.beforeAll(() => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
});

async function setupMobile(
  page: import("@playwright/test").Page,
  w: number,
  h: number,
  scheme: "light" | "dark"
) {
  await page.setViewportSize({ width: w, height: h });
  await page.goto("/community");
  await page.evaluate((s) => {
    localStorage.setItem("iyou-cookie-consent", "essential");
    document.cookie = `iyu-color-scheme=${s}; path=/; max-age=31536000`;
    localStorage.setItem("iyu-color-scheme", s);
    document.documentElement.setAttribute("data-color-scheme", s);
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(s);
  }, scheme);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.evaluate((s) => {
    document.documentElement.setAttribute("data-color-scheme", s);
    document.documentElement.classList.remove("light", "dark");
    document.documentElement.classList.add(s);
  }, scheme);
}

test.describe("Community Mobile UI — Step 2 (App Switcher Sheet)", () => {
  for (const { w, h } of WIDTHS) {
    for (const scheme of SCHEMES) {
      test(`opens cleanly with no overflow (${w}px ${scheme})`, async ({ page }) => {
        await setupMobile(page, w, h, scheme);
        await page.getByTestId("community-m-logo-switcher").click();
        await expect(page.getByTestId("community-m-switcher-sheet")).toBeVisible();
        await expect(page.getByTestId("community-m-switcher-community")).toBeVisible();
        await expect(page.getByTestId("community-m-switcher-current-badge")).toBeVisible();
        await expect(page.getByTestId("community-m-switcher-home")).toBeVisible();

        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth
        );
        expect(hasOverflow).toBe(false);

        await page.waitForTimeout(300);
        await page.screenshot({
          path: path.join(OUT_DIR, `switcher-${w}-${scheme}.png`),
          fullPage: false,
        });
      });
    }
  }

  test("closes on Escape and returns focus to logo button", async ({ page }) => {
    await setupMobile(page, 390, 844, "light");
    const logo = page.getByTestId("community-m-logo-switcher");
    await logo.click();
    await expect(page.getByTestId("community-m-switcher-sheet")).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(page.getByTestId("community-m-switcher-sheet")).toBeHidden();
    await expect(logo).toBeFocused();
  });

  test("closes on outside backdrop tap", async ({ page }) => {
    await setupMobile(page, 390, 844, "dark");
    await page.getByTestId("community-m-logo-switcher").click();
    await expect(page.getByTestId("community-m-switcher-sheet")).toBeVisible();

    // Click near the top of the backdrop (above the sheet)
    await page.getByTestId("community-m-switcher-backdrop").click({ position: { x: 195, y: 40 } });
    await expect(page.getByTestId("community-m-switcher-sheet")).toBeHidden();
  });

  test("cart count badge hidden when empty and shown when > 0", async ({ page }) => {
    await setupMobile(page, 390, 844, "light");
    await page.evaluate(() => localStorage.removeItem("iyou-cart"));
    await page.reload({ waitUntil: "domcontentloaded" });

    await page.getByTestId("community-m-logo-switcher").click();
    await expect(page.getByTestId("community-m-switcher-cart-count")).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Seed real cart shape used by zustand persist store
    await page.evaluate(() => {
      localStorage.setItem(
        "iyou-cart",
        JSON.stringify({
          state: {
            items: [
              {
                productId: "p1",
                slug: "esp32",
                name: "ESP32",
                sku: "MCU-ESP32",
                pricePaise: 45000,
                mrpPaise: 50000,
                gstRate: 18,
                imageUrl: null,
                stockQty: 5,
                quantity: 3,
              },
            ],
          },
          version: 0,
        })
      );
    });
    await page.reload({ waitUntil: "networkidle" });
    await page.getByTestId("community-m-logo-switcher").click();
    await expect(page.getByTestId("community-m-switcher-cart-count")).toHaveText("3");
  });

  test("exits to main app via Back to InnovativeyoU home", async ({ page }) => {
    await setupMobile(page, 390, 844, "light");
    await page.getByTestId("community-m-logo-switcher").click();
    await page.getByTestId("community-m-switcher-home").click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("rows link to exact existing main-app routes", async ({ page }) => {
    await setupMobile(page, 390, 844, "light");
    await page.getByTestId("community-m-logo-switcher").click();
    await expect(page.getByTestId("community-m-switcher-shop")).toHaveAttribute("href", "/shop");
    await expect(page.getByTestId("community-m-switcher-projects")).toHaveAttribute("href", "/kits");
    await expect(page.getByTestId("community-m-switcher-learn")).toHaveAttribute("href", "/blog");
    await expect(page.getByTestId("community-m-switcher-ai")).toHaveAttribute("href", "/ai");
    await expect(page.getByTestId("community-m-switcher-workspace")).toHaveAttribute(
      "href",
      "/workspace"
    );
    await expect(page.getByTestId("community-m-switcher-cart")).toHaveAttribute("href", "/cart");
    await expect(page.getByTestId("community-m-switcher-home")).toHaveAttribute("href", "/");
  });
});
