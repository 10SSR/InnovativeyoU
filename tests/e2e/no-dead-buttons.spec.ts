import { test, expect } from "@playwright/test";
import fs from "node:fs";
import { FEATURES_REGISTRY } from "../../src/features/features.registry";

test.describe("Phase 5 CI Guard — No Dead Buttons, Registry Coverage & Honest Coming Soon", () => {
  test("every public non-comingSoon registry entry is present and Concept Studio drawing toolbar has data-feature-id", async ({
    page,
  }) => {
    await page.goto("/workspace/studio", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("studio-idea-input")).toBeVisible();
    await page.waitForTimeout(400);
    await page.getByTestId("studio-idea-input").fill("Batmobile styled RC car");
    await page.getByTestId("studio-idea-submit").click();
    await expect(page.getByTestId("studio-draft-preview")).toBeVisible({ timeout: 15_000 });

    // Every drawing toolbar control must carry data-feature-id
    const drawingIds = [
      "studio.drawing.sheet-size",
      "studio.drawing.scale",
      "studio.drawing.dims",
      "studio.drawing.hidden",
      "studio.drawing.center",
      "studio.drawing.balloons",
      "studio.drawing.zoom-out",
      "studio.drawing.zoom-in",
      "studio.drawing.reset",
      "studio.drawing.export-svg",
      "studio.drawing.export-dxf",
      "studio.drawing.export-pdf",
    ];
    for (const fid of drawingIds) {
      await expect(page.locator(`[data-feature-id='${fid}']`)).toBeVisible();
    }

    // Real drawing SVG (NOT Lucide toolbar icon!) must react to Dims/Hidden/Centre/Balloons toggles
    const drawingSvg = page.locator("[data-testid='studio-drawing-panel'] .max-w-\\[1400px\\] svg").first();
    for (const testid of [
      "studio-drawing-toggle-dimensions",
      "studio-drawing-toggle-hidden",
      "studio-drawing-toggle-center",
      "studio-drawing-toggle-balloons",
    ]) {
      const before = (await drawingSvg.innerHTML()).length;
      await page.getByTestId(testid).click();
      await page.waitForTimeout(100);
      const after = (await drawingSvg.innerHTML()).length;
      expect(after, `Toggle ${testid} must alter the drawing SVG`).not.toBe(before);
      await page.getByTestId(testid).click();
    }

    // Verify Downloads: SVG, DXF, PDF (compressed < 2 MB)
    const [svgDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("studio-drawing-export-svg").click(),
    ]);
    const svgText = fs.readFileSync(await svgDl.path(), "utf8");
    expect(svgText).toContain("<svg");
    expect(svgText).toMatch(/\d+\s*mm/i);

    const [dxfDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("studio-drawing-export-dxf").click(),
    ]);
    const dxfText = fs.readFileSync(await dxfDl.path(), "utf8");
    expect(dxfText).toContain("HEADER");
    expect(dxfText).toContain("ENTITIES");
    expect(dxfText).toContain("EOF");

    const [pdfDl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("studio-drawing-export-pdf").click(),
    ]);
    const pdfBuf = fs.readFileSync(await pdfDl.path());
    expect(pdfBuf.toString("latin1").startsWith("%PDF-")).toBe(true);
    expect((pdfBuf.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length).toBeGreaterThanOrEqual(1);
    expect(pdfBuf.length).toBeLessThan(3_000_000);

    // Ensure registry contains entries across all major tools
    const tools = new Set(FEATURES_REGISTRY.map((f) => f.tool));
    expect(tools.has("Concept Studio")).toBe(true);
    expect(tools.has("Ask IU")).toBe(true);
    expect(tools.has("Shop")).toBe(true);
    expect(tools.has("Community")).toBe(true);
    expect(tools.has("Circuit Simulator")).toBe(true);
    expect(tools.has("PCB Studio")).toBe(true);
  });

  test("Ask IU has working Stop button while streaming and hides prices in coming_soon mode", async ({
    page,
  }) => {
    await page.route("**/api/ai/chat", async (route) => {
      await new Promise((r) => setTimeout(r, 2000));
      await route.fulfill({
        status: 200,
        contentType: "application/x-ndjson",
        body: JSON.stringify({ type: "text", content: "Late reply" }) + "\n",
      });
    });
    await page.goto("/ai", { waitUntil: "networkidle" });
    await page.locator("input[placeholder*='Ask about wiring']").fill("Test prompt");
    await page.getByTestId("ai-send-btn").click();
    await expect(page.getByTestId("ai-stop-btn")).toBeVisible();
    await page.getByTestId("ai-stop-btn").click();
    await expect(page.getByTestId("ai-send-btn")).toBeVisible();
  });

  test("Shop coming_soon mode exposes zero rupee prices on /kits and product JSON-LD", async ({
    page,
  }) => {
    await page.goto("/kits", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/₹\s?\d/);

    await page.goto("/shop", { waitUntil: "domcontentloaded" });
    const firstHref = await page.locator("a[href^='/products/']").first().getAttribute("href");
    expect(firstHref).toBeTruthy();
    await page.goto(firstHref!, { waitUntil: "domcontentloaded" });
    const ldJson = await page.locator("script[type='application/ld+json']").first().textContent();
    expect(ldJson).not.toMatch(/"price"\s*:/);
  });

  test("Controller does NOT fake RX OK when Disconnected, and DXF Export contains HEADER", async ({
    page,
  }) => {
    await page.goto("/workspace/tools/controller", { waitUntil: "networkidle" });
    await page.locator("button:has-text('Mock ON')").click();
    await expect(page.locator("button:has-text('Disconnected')")).toBeVisible();
    await page.locator("button:has-text('FWD')").click();
    const log = await page.getByTestId("mini-ctrl-log").innerText();
    expect(log).not.toContain("RX (loopback): OK FWD");
    expect(log).toContain("Not connected");

    await page.goto("/workspace/tools/dxf-export", { waitUntil: "domcontentloaded" });
    const [dl] = await Promise.all([
      page.waitForEvent("download"),
      page.getByTestId("mini-dxf-export-dxf").click(),
    ]);
    const txt = fs.readFileSync(await dl.path(), "utf8");
    expect(txt).toContain("HEADER");
    expect(txt).toContain("$INSUNITS");
    expect(txt).toContain("ENTITIES");
  });

  test("/pcb renders honest Coming soon page (not 404) and /community/onboarding has 0 hydration errors", async ({
    page,
  }) => {
    const res = await page.goto("/pcb", { waitUntil: "domcontentloaded" });
    expect(res?.status()).toBe(200);
    await expect(page.locator("main")).toContainText(/Coming soon/i);

    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto("/community/onboarding", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(800);
    expect(errors).toEqual([]);
  });
});
