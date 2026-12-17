import { test, expect } from "@playwright/test";

test.describe("Home UI Wiring Guide", () => {
  test("no console.error, failed requests, or banned bluff copy on /", async ({ page }) => {
    const consoleErrors: string[] = [];
    const failedRequests: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("requestfailed", (req) => {
      const url = req.url();
      // Ignore analytics or external font/telemetry if blocked
      if (!url.includes("analytics") && !url.includes("gtag")) {
        failedRequests.push(`${req.method()} ${url}: ${req.failure()?.errorText}`);
      }
    });

    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toMatch(/50K|4\.8|24\/7|Trusted by|Lorem/i);
    expect(consoleErrors).toEqual([]);
    expect(failedRequests).toEqual([]);
  });

  test("all rendered header, hero, feature, and trust testids work", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    // Brand & Nav Home
    await expect(page.getByTestId("brand")).toHaveAttribute("href", "/");
    await expect(page.getByTestId("nav-home")).toHaveAttribute("aria-current", "page");

    // Products dropdown
    const productsTrigger = page.getByTestId("nav-products-trigger");
    await productsTrigger.click();
    await expect(productsTrigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("nav-products-menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(productsTrigger).toHaveAttribute("aria-expanded", "false");

    // Resources dropdown
    const resourcesTrigger = page.getByTestId("nav-resources-trigger");
    await resourcesTrigger.click();
    await expect(resourcesTrigger).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByTestId("nav-resources-menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(resourcesTrigger).toHaveAttribute("aria-expanded", "false");

    // Sign In modal
    await page.getByTestId("signin-button").click();
    await expect(page.getByTestId("signin-modal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("signin-modal")).toBeHidden();

    // Wishlist button (signed out -> opens sign-in modal)
    await page.getByTestId("wishlist-button").click();
    await expect(page.getByTestId("signin-modal")).toBeVisible();
    await page.keyboard.press("Escape");

    // Trust bar items
    for (const i of [1, 2, 3, 4]) {
      await expect(page.getByTestId(`trust-item-${i}`)).toBeVisible();
    }

    // Navigation links
    await page.getByTestId("nav-kits").click();
    await expect(page).toHaveURL(/\/kits/);

    await page.goto("/");
    await page.getByTestId("nav-ai").click();
    await expect(page).toHaveURL(/\/ai/);

    await page.goto("/");
    await page.getByTestId("nav-about").click();
    await expect(page).toHaveURL(/\/about/);

    await page.goto("/");
    await page.getByTestId("hero-start-exploring").click();
    await expect(page).toHaveURL(/\/shop/);

    await page.goto("/");
    await page.getByTestId("card-ai-cta").click();
    await expect(page).toHaveURL(/\/ai$/);

    await page.goto("/");
    await page.getByTestId("card-kits").click();
    await expect(page).toHaveURL(/\/kits/);

    await page.goto("/");
    await page.getByTestId("card-checker").click();
    await expect(page).toHaveURL(/\/compatibility/);

    await page.goto("/");
    await page.getByTestId("promo-cta").click();
    await expect(page).toHaveURL(/\/ai\?intent=project-ideas/);

    await page.goto("/");
    await page.getByTestId("cart-button").click();
    await expect(page).toHaveURL(/\/cart/);
  });

  test("typo-friendly search suggestions and submit", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const input = page.getByTestId("search-input");
    await input.fill("arduno");
    const panel = page.getByTestId("search-panel");
    await expect(panel).toBeVisible({ timeout: 5000 });

    await input.press("Enter");
    await expect(page).toHaveURL(/\/search\?q=arduno/);
  });

  test("cart badge hidden when empty and shows 1 after adding a product", async ({ page }) => {
    await page.goto("/");
    const badge = page.getByTestId("cart-count");
    await expect(badge).toBeHidden();

    // Seed localStorage cart with 1 purchasable item and reload
    await page.evaluate(() => {
      window.localStorage.setItem(
        "iyou-cart",
        JSON.stringify({
          state: {
            items: [
              {
                productId: "test-prod-1",
                slug: "esp32-devkit-v1",
                name: "ESP32 DevKit V1",
                sku: "ESP32-V1",
                pricePaise: 49900,
                mrpPaise: 59900,
                gstRate: 18,
                imageUrl: null,
                stockQty: 10,
                quantity: 1,
              },
            ],
            lastRemovedItem: null,
            drawerOpen: false,
          },
          version: 0,
        })
      );
    });
    await page.reload();
    await expect(badge).toBeVisible();
    await expect(badge).toHaveText("1");
  });

  test("mobile 390px: menu-toggle opens nav and no horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const toggle = page.getByTestId("menu-toggle");
    await expect(toggle).toBeVisible();
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(page.locator("#site-nav")).toBeVisible();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(overflow).toBe(false);
  });

  test("all internal links on / return non-404", async ({ page, request }) => {
    await page.goto("/");
    const hrefs = await page.evaluate(() => {
      const links = Array.from(document.querySelectorAll<HTMLAnchorElement>("a[href]"));
      return Array.from(
        new Set(
          links
            .map((a) => a.getAttribute("href") || "")
            .filter((h) => h.startsWith("/") && !h.startsWith("//"))
        )
      );
    });

    for (const href of hrefs) {
      const res = await request.get(href);
      expect(res.status(), `Expected ${href} not to be 404`).toBeLessThan(400);
    }
  });
});
