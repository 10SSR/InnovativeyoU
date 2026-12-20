import { test, expect } from "@playwright/test";

const FORBIDDEN_TEXT = /50K|4\.8|24\/7|Trusted by|Lorem|Alfred|Bruce|Batman|Gotham/i;

test.describe("Workspace Command Deck (Phase 1)", () => {
  for (const vp of [
    { name: "desktop-1280", width: 1280, height: 800 },
    { name: "desktop-1536", width: 1536, height: 900 },
    { name: "mobile-390", width: 390, height: 844 },
  ]) {
    test(`renders cleanly at ${vp.name} with no horizontal scroll and zero auto popups`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/workspace");

      await expect(page.getByTestId("ws-panel-health")).toBeVisible();
      await expect(page.getByTestId("ws-panel-assistant")).toBeVisible();
      await expect(page.getByTestId("ws-command-input")).toBeVisible();

      // Zero visible auto pop-ups
      await expect(page.locator('[role="dialog"]:visible')).toHaveCount(0);

      // No horizontal overflow
      const hasOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(hasOverflow).toBe(false);

      // No forbidden franchise or bluff text
      const bodyText = await page.locator("body").innerText();
      expect(bodyText).not.toMatch(FORBIDDEN_TEXT);

      // Guest sees sign-in prompt, no project health bars
      await expect(page.getByTestId("ws-health-signin")).toBeVisible();
      await expect(page.getByTestId("ws-health-plan")).toHaveCount(0);
    });
  }

  test("reduced motion skips boot overlay and disables scanline animation", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/workspace");
    await expect(page.getByTestId("ws-boot-overlay")).toHaveCount(0);
    const scanDisplay = await page
      .locator(".ws-scanline")
      .evaluate((el) => getComputedStyle(el).display);
    expect(scanDisplay).toBe("none");
  });

  test("voice button reports honest unsupported message when SpeechRecognition is unavailable", async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(() => {
      delete (window as unknown as Record<string, unknown>).SpeechRecognition;
      delete (window as unknown as Record<string, unknown>).webkitSpeechRecognition;
    });
    await page.goto("/workspace");

    const voiceBtn = page.getByTestId("ws-voice-btn");
    await expect(voiceBtn).toBeVisible();
    await voiceBtn.click();
    await expect(page.getByTestId("ws-voice-status")).toHaveText(
      "Not supported in this browser"
    );
  });

  test("keyboard navigation reaches command input via Ctrl+K", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/workspace");
    // Wait for client hydration (device clock populated in useEffect)
    await expect(page.getByTestId("ws-clock")).not.toHaveText("");
    await page.keyboard.press("Control+k");
    await expect(page.getByTestId("ws-command-input")).toBeFocused();
  });
});
