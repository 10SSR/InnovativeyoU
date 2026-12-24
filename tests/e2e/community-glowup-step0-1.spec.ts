import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const WIDTHS = [
  { w: 360, h: 780 },
  { w: 390, h: 844 },
  { w: 430, h: 932 },
];
const SCHEMES: ("light" | "dark")[] = ["light", "dark"];
const OUT_DIR = path.resolve("test-results/mobile-glowup-step0-1");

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

test.describe("Community Mobile Glow-up — Step 0 & Step 1", () => {
  test("Step 0: posts API returns 200 and UI shows honest empty state (not error)", async ({
    page,
    request,
  }) => {
    const apiRes = await request.get("/api/community/posts?feed=explore&limit=12");
    expect(apiRes.status()).toBe(200);
    const body = await apiRes.json();
    expect(Array.isArray(body.posts)).toBe(true);

    await setupMobile(page, 390, 844, "light");
    await expect(page.getByTestId("community-feed-empty")).toBeVisible();
    await expect(page.getByTestId("community-feed-error")).toHaveCount(0);
  });

  test("Step 0: shows error state with Retry on real 503 failure (no stack trace)", async ({
    page,
  }) => {
    await page.route("**/api/community/posts**", async (route) => {
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "We couldn't load posts right now. Please try again." }),
      });
    });

    await setupMobile(page, 390, 844, "light");
    await expect(page.getByTestId("community-feed-error")).toBeVisible();
    await expect(page.getByTestId("community-feed-retry")).toBeVisible();
    await expect(page.getByTestId("community-feed-error")).not.toContainText("Error:");
    await expect(page.getByTestId("community-feed-error")).not.toContainText("at ");
  });

  test("Step 0: shows loading skeleton before feed resolves", async ({ page }) => {
    await page.route("**/api/community/posts**", async (route) => {
      await new Promise((r) => setTimeout(r, 800));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ posts: [], nextCursor: null, followingCount: 0 }),
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/community", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("community-feed-loading")).toBeVisible();
    await expect(page.getByTestId("community-feed-empty")).toBeVisible({ timeout: 5000 });
  });

  for (const { w, h } of WIDTHS) {
    for (const scheme of SCHEMES) {
      test(`Step 1: tokens, contrast, and rounded corners (${w}px ${scheme})`, async ({
        page,
      }) => {
        await setupMobile(page, w, h, scheme);
        await expect(page.getByTestId("community-feed-empty")).toBeVisible();

        const check = await page.evaluate(() => {
          const shell = document.querySelector(".iyu-comm-shell");
          if (!shell) return null;
          const cs = getComputedStyle(shell);
          return {
            bg: cs.getPropertyValue("--comm-bg").trim(),
            surface: cs.getPropertyValue("--comm-surface").trim(),
            surface2: cs.getPropertyValue("--comm-surface-2").trim(),
            text: cs.getPropertyValue("--comm-text").trim(),
            text2: cs.getPropertyValue("--comm-text-2").trim(),
            rMd: cs.getPropertyValue("--r-md").trim(),
            rFull: cs.getPropertyValue("--r-full").trim(),
            goldInk: cs.getPropertyValue("--comm-gold-ink").trim(),
          };
        });

        const normalizeHex = (v: string) => {
          const s = v.toLowerCase();
          return s.length === 4 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : s;
        };

        expect(check).not.toBeNull();
        expect(normalizeHex(check!.bg)).toBe(scheme === "dark" ? "#000000" : "#e9edf5");
        expect(check!.rMd).toBe("20px");
        expect(check!.rFull).toBe("999px");
        expect(normalizeHex(check!.goldInk)).toBe(scheme === "dark" ? "#0a0a0a" : "#101622");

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
});
