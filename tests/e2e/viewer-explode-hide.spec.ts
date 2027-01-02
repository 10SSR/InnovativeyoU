import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

test.use({
  launchOptions: {
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--ignore-gpu-blocklist",
    ],
  },
});

const AFTER_DIR = path.join(process.cwd(), "docs", "viewer", "after");
const FAMILIES = ["drone", "car", "hexapod", "arm", "aircraft", "hand"] as const;

test.describe("3D Viewer Explode, Labels & Hide Upgrade (WebGL Proof)", () => {
  test.setTimeout(180_000);

  test("captures after screenshots at 0/50/100% for all 6 families with zero label overlaps", async ({
    page,
  }) => {
    fs.mkdirSync(AFTER_DIR, { recursive: true });
    await page.setViewportSize({ width: 1280, height: 860 });

    for (const family of FAMILIES) {
      await page.goto(`/workspace/studio/viewer-lab?family=${family}&view=3d`, {
        waitUntil: "networkidle",
      });
      const viewer = page.getByTestId("studio-3d-viewer");
      await expect(viewer).toBeVisible({ timeout: 20_000 });
      await page.waitForTimeout(800);

      // Pause continuous animation if active so software WebGL renders deterministically
      const playToggle = page.getByTestId("studio-3d-play-toggle");
      if ((await playToggle.count()) > 0) {
        const text = (await playToggle.textContent()) ?? "";
        if (text.toLowerCase().includes("pause")) {
          await playToggle.click();
        }
      }

      // Check zero label overlaps at default camera
      const overlaps = Number(
        (await viewer.getAttribute("data-label-overlaps")) ?? "0"
      );
      expect(overlaps, `${family} should have 0 label overlaps at default camera`).toBe(0);

      const slider = page.getByTestId("studio-3d-explode-slider");
      for (const pct of [0, 50, 100]) {
        await slider.fill(String(pct));
        await slider.dispatchEvent("input");
        await slider.dispatchEvent("change");
        await expect(viewer).toHaveAttribute("data-exploded-pct", String(pct));
        await page.waitForTimeout(500);
        await viewer.screenshot({
          path: path.join(AFTER_DIR, `${family}-explode-${pct}.png`),
          animations: "disabled",
          timeout: 45_000,
        });
      }
    }
  });

  test("every viewer control responds to real user clicks and downloads valid exports", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto("/workspace/studio/viewer-lab?family=drone&view=3d", {
      waitUntil: "networkidle",
    });
    const viewer = page.getByTestId("studio-3d-viewer");
    await expect(viewer).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(600);

    // Pause animation for deterministic screenshots/clicks
    const playToggle = page.getByTestId("studio-3d-play-toggle");
    if ((await playToggle.count()) > 0) {
      await playToggle.click();
      await expect(viewer).toHaveAttribute("data-playing", "false");
      await playToggle.click();
      await expect(viewer).toHaveAttribute("data-playing", "true");
      await playToggle.click();
    }

    // View presets
    for (const preset of ["front", "back", "left", "right", "top", "bottom", "iso"]) {
      const btn = page.getByTestId(`studio-3d-view-${preset}`);
      await expect(btn).toBeVisible();
      await btn.click();
      await page.waitForTimeout(100);
    }

    // Projection toggle
    const projBtn = page.getByTestId("studio-3d-projection-toggle");
    await projBtn.click();
    await expect(viewer).toHaveAttribute("data-projection", "ortho");
    await projBtn.click();
    await expect(viewer).toHaveAttribute("data-projection", "perspective");

    // Display modes
    const dispSel = page.getByTestId("studio-3d-display-mode");
    for (const mode of ["shaded", "wireframe", "hidden-line", "x-ray", "shaded-edges"]) {
      await dispSel.selectOption(mode);
      await expect(viewer).toHaveAttribute("data-display-mode", mode);
    }

    // Label modes
    const labelSel = page.getByTestId("studio-3d-label-mode");
    await labelSel.selectOption("off");
    await expect(viewer).toHaveAttribute("data-label-mode", "off");
    await expect(viewer).toHaveAttribute("data-label-count", "0");
    await labelSel.selectOption("selected");
    await expect(viewer).toHaveAttribute("data-label-mode", "selected");
    await labelSel.selectOption("all");
    await expect(viewer).toHaveAttribute("data-label-mode", "all");

    // Leader lines toggle + explode group selector
    const leadersBtn = page.getByTestId("studio-3d-toggle-leaders");
    await leadersBtn.click();
    await expect(viewer).toHaveAttribute("data-leader-lines", "off");
    await leadersBtn.click();
    await expect(viewer).toHaveAttribute("data-leader-lines", "on");

    const groupSel = page.getByTestId("studio-3d-explode-group");
    const groupValues = await groupSel.locator("option").evaluateAll((opts) =>
      opts.map((o) => (o as HTMLOptionElement).value)
    );
    expect(groupValues.length).toBeGreaterThan(1);
    await groupSel.selectOption(groupValues[1]!);
    await expect(viewer).toHaveAttribute("data-explode-group", groupValues[1]!);
    await groupSel.selectOption("all");

    // Measure tool toggle
    await page.getByTestId("studio-3d-measure-toggle").click();
    await expect(page.getByTestId("studio-3d-measure-readout")).toBeVisible();
    await page.getByTestId("studio-3d-measure-toggle").click();

    // Help dialog
    await page.getByTestId("studio-3d-help-toggle").click();
    await expect(page.getByTestId("studio-3d-help-dialog")).toBeVisible();
    await page.getByTestId("studio-3d-help-toggle").click();

    // Section plane selector
    const secSel = page.getByTestId("studio-3d-section-axis");
    await secSel.selectOption("y");
    await expect(viewer).toHaveAttribute("data-section-axis", "y");
    await expect(page.getByTestId("studio-3d-section-slider")).toBeVisible();
    await secSel.selectOption("off");
    await expect(viewer).toHaveAttribute("data-section-axis", "off");

    // Speed slider
    const speedSlider = page.getByTestId("studio-3d-speed-slider");
    if ((await speedSlider.count()) > 0) {
      await speedSlider.fill("2");
      await speedSlider.dispatchEvent("change");
    }

    // Export downloads (GLB, STL, OBJ) non-empty
    for (const fmt of ["glb", "stl", "obj"]) {
      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 20_000 }),
        page.getByTestId(`studio-3d-export-${fmt}`).click(),
      ]);
      const p = await download.path();
      expect(p).toBeTruthy();
      const stat = fs.statSync(p!);
      expect(stat.size, `${fmt.toUpperCase()} download should be non-empty`).toBeGreaterThan(50);
    }
  });

  test("hide mode, undo/redo, show all, quick views, assembly tree groups & mobile layout", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto("/workspace/studio/viewer-lab?family=drone&view=3d", {
      waitUntil: "networkidle",
    });
    const viewer = page.getByTestId("studio-3d-viewer");
    await expect(viewer).toBeVisible({ timeout: 20_000 });
    await page.waitForTimeout(500);

    // Hide mode on + banner + Escape exits without unhiding
    await page.getByTestId("studio-3d-hide-mode").click();
    await expect(viewer).toHaveAttribute("data-hide-mode", "on");
    await expect(page.getByTestId("studio-3d-hide-banner")).toBeVisible();

    // Switch to Tree tab and hide 3 individual parts
    await page.getByTestId("studio-left-tab-tree").click();
    const eyeBtns = page.locator("[data-testid^='studio-tree-hide-']");
    const eyeCount = await eyeBtns.count();
    expect(eyeCount).toBeGreaterThanOrEqual(3);
    await eyeBtns.nth(0).click();
    await eyeBtns.nth(1).click();
    await eyeBtns.nth(2).click();
    await expect(viewer).toHaveAttribute("data-hidden-count", "3");

    // Exit hide mode via Escape -> hidden parts MUST remain hidden
    await viewer.focus();
    await page.keyboard.press("Escape");
    await expect(viewer).toHaveAttribute("data-hide-mode", "off");
    await expect(viewer).toHaveAttribute("data-hidden-count", "3");

    // Separate Hide Undo once -> 2 hidden
    await page.getByTestId("studio-3d-hide-undo").click();
    await expect(viewer).toHaveAttribute("data-hidden-count", "2");

    // Redo -> 3 hidden
    await page.getByTestId("studio-3d-hide-redo").click();
    await expect(viewer).toHaveAttribute("data-hidden-count", "3");

    // Show all -> 0 hidden
    await page.getByTestId("studio-3d-show-all").click();
    await expect(viewer).toHaveAttribute("data-hidden-count", "0");

    // Quick views: Electronics only, Mechanical only, X-ray
    await page.getByTestId("studio-3d-quick-electronics").click();
    const elecHidden = Number((await viewer.getAttribute("data-hidden-count")) ?? "0");
    expect(elecHidden).toBeGreaterThan(0);

    await page.getByTestId("studio-3d-quick-mechanical").click();
    const mechHidden = Number((await viewer.getAttribute("data-hidden-count")) ?? "0");
    expect(mechHidden).toBeGreaterThan(0);

    await page.getByTestId("studio-3d-quick-xray").click();
    await expect(viewer).toHaveAttribute("data-display-mode", "x-ray");

    // Export scope selector
    await page.getByTestId("studio-3d-export-scope").selectOption("visible");
    await expect(page.getByTestId("studio-3d-export-scope")).toHaveValue("visible");

    // Reset restores clean studio shaded view
    await page.getByTestId("studio-3d-reset-controls").click();
    await expect(viewer).toHaveAttribute("data-hidden-count", "0");
    await expect(viewer).toHaveAttribute("data-display-mode", "shaded");

    // Mobile viewport check (390×844)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(400);
    await expect(viewer).toBeVisible();
    const hideBox = await page.getByTestId("studio-3d-hide-mode").boundingBox();
    expect(hideBox).toBeTruthy();
    expect(hideBox!.height).toBeGreaterThanOrEqual(36);
    await viewer.screenshot({
      path: path.join(AFTER_DIR, "drone-mobile-390.png"),
      animations: "disabled",
      timeout: 45_000,
    });
  });
});
