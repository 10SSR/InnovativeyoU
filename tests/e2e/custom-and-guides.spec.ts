import { test, expect } from "@playwright/test";

test.describe("Custom Projects & Guides UI", () => {
  test("Custom Projects hub and /custom/new prefill work without console errors or horizontal scroll", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/custom");
    await expect(page.getByRole("heading", { name: "Custom Projects" })).toBeVisible();

    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toMatch(/50K|4\.8|24\/7|Trusted by|Lorem/i);

    await page.goto(
      "/custom/new?type=3d-print&description=Snap-fit%20ESP32%20enclosure"
    );
    await expect(page.getByTestId("custom-form")).toBeVisible();
    await expect(page.getByTestId("custom-type")).toHaveValue("3d-print");
    await expect(page.getByTestId("custom-description")).toHaveValue(
      "Snap-fit ESP32 enclosure"
    );

    for (const width of [390, 1280, 1536]) {
      await page.setViewportSize({ width, height: 800 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow).toBe(false);
    }

    expect(consoleErrors).toEqual([]);
  });
});
