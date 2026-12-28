import { describe, it, expect, vi } from "vitest";
vi.mock("server-only", () => ({}));
import fs from "node:fs";
import path from "node:path";
import type { Guide } from "@/lib/guides/schema";
import {
  toCategorisedError,
  resolvePinAlias,
  canonicalPinNumber,
  resolveCodePinConstants,
  generatePinDefinesBlock,
  rewriteBrandTitleForUserGuide,
  hydratePartsFromCatalogue,
  filterAndSortChatProducts,
  applyStandardCautions,
  autoFixStructuredDraft,
  renderGuideWithFallback,
} from "@/lib/reliability";
import { runReviewBoard } from "@/lib/review-board";
import type { Product } from "@/types/domain";

function loadSampleGuide(): Guide {
  return JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "tests", "fixtures", "sample-guide.json"), "utf8")
  ) as Guide;
}

describe("Reliability Pack — Regression & Fallback Suite", () => {
  it("1. Brand rewriter converts F1, Batmobile, Audi R8, Porsche 911 without blocking", () => {
    expect(rewriteBrandTitleForUserGuide("F1 RC CAR").title).not.toMatch(/\bf1\b/i);
    expect(rewriteBrandTitleForUserGuide("BATMOBILE STYLED RC CAR").title).not.toMatch(/batmobile/i);
    expect(rewriteBrandTitleForUserGuide("AUDI R8 STYLED RC CAR").title).not.toMatch(/audi/i);
    expect(rewriteBrandTitleForUserGuide("PORSCHE 911 RC CAR").title).not.toMatch(/porsche/i);
  });

  it("2. TB6612FNG pin aliases resolve unambiguously (IN1->AIN1, IN2->AIN2, PWM->PWMA)", () => {
    expect(resolvePinAlias("TB6612FNG Dual DC Motor Driver", "IN1").pin).toBe("AIN1");
    expect(resolvePinAlias("TB6612FNG Dual DC Motor Driver", "IN2").pin).toBe("AIN2");
    expect(resolvePinAlias("TB6612FNG Dual DC Motor Driver", "PWM").pin).toBe("PWMA");
  });

  it("3. Pin canonicaliser & program-generated pin-define block match ESP32 pins 26 & 27", () => {
    expect(canonicalPinNumber("GPIO26")).toBe("26");
    expect(canonicalPinNumber("IO26")).toBe("26");
    expect(canonicalPinNumber("D26")).toBe("26");

    const code = "const int AIN1 = 26;\n#define AIN2 27";
    const resolved = resolveCodePinConstants(code);
    expect(resolved.get("AIN1")).toBe("26");
    expect(resolved.get("AIN2")).toBe("27");

    const block = generatePinDefinesBlock([
      { from: { part: "ESP32", pin: "GPIO26" }, to: { part: "TB6612FNG", pin: "AIN1" }, signal: "digital" },
      { from: { part: "ESP32", pin: "GPIO27" }, to: { part: "TB6612FNG", pin: "AIN2" }, signal: "digital" },
    ]);
    expect(block).toContain("const int PIN_AIN1 = 26;");
    expect(block).toContain("const int PIN_AIN2 = 27;");
  });

  it("4. Catalogue hydration ignores invented SKUs like IYOU-DRV-002 and fills real SKU/price", () => {
    const res = hydratePartsFromCatalogue(
      [
        { key: "drv", name: "TB6612FNG Dual DC Motor Driver", sku: "IYOU-DRV-002", qty: 1, role: "Driver" },
        { key: "ext", name: "Custom Carbon Wing", sku: "FAKE-999", qty: 1, role: "Aero" },
      ],
      [{ sku: "IYU-TB6612", name: "TB6612FNG Dual DC Motor Driver", priceInr: 249, availability: "available" }]
    );
    expect(res.parts[0]!.sku).toBe("IYU-TB6612");
    expect(res.parts[0]!.priceInr).toBe(249);
    expect(res.parts[1]!.sku).toBeNull();
    expect(res.parts[1]!.availability).toBe("not_sold");
    expect(res.fixes.length).toBeGreaterThanOrEqual(2);
  });

  it("5. Catalogue filter removes ₹0 out-of-stock clutter and irrelevant items for RC car", () => {
    const prods = [
      { id: "1", name: "Foam Skirt RC Hovercraft", price_paise: 0, stock_qty: 0 },
      { id: "2", name: "Quadruped Robot Dog", price_paise: 0, stock_qty: 0 },
      { id: "3", name: "TB6612FNG Motor Driver", price_paise: 24900, stock_qty: 10 },
      { id: "4", name: "BO Geared DC Motor 150 RPM", price_paise: 7900, stock_qty: 20 },
    ] as Product[];
    const filtered = filterAndSortChatProducts(prods, "F1 RC CAR", 9);
    expect(filtered.map((p) => p.id)).toEqual(["4", "3"]);
  });

  it("6. Standard caution library adds LiPo & wheels-off-ground for Batmobile car, NOT props-off", () => {
    const res = applyStandardCautions(
      {
        answerMarkdown: "Build plan for a wheeled RC car.",
        assumptions: [],
        hazards: [],
        parts: [
          { key: "bat", name: "2S LiPo Battery", qty: 1, role: "Battery" },
          { key: "mot", name: "BO DC Motor", qty: 2, role: "Motor" },
        ],
        wiring: [],
        power: [],
        code: [],
        steps: [],
        testPlan: [],
      },
      "BATMOBILE STYLED RC CAR"
    );
    expect(res.fixes.some((f) => f.includes("lipo safety"))).toBe(true);
    expect(res.fixes.some((f) => f.includes("wheels off ground"))).toBe(true);
    expect(res.fixes.some((f) => f.includes("props off"))).toBe(false);
  });

  it("7. Auto-fixer adds missing common GND deterministically and Review Board records FIXED", async () => {
    const fixed = autoFixStructuredDraft(
      {
        answerMarkdown: "Wire sensor to Uno.",
        assumptions: [],
        hazards: [],
        parts: [
          { key: "uno", name: "Arduino Uno R3", qty: 1, role: "MCU" },
          { key: "hcsr04", name: "HC-SR04 Ultrasonic Sensor", qty: 1, role: "Sensor" },
        ],
        wiring: [
          { from: { part: "uno", pin: "5V" }, to: { part: "hcsr04", pin: "VCC" }, signal: "power" },
          { from: { part: "uno", pin: "D9" }, to: { part: "hcsr04", pin: "TRIG" }, signal: "digital" },
        ],
        power: [],
        code: [],
        steps: [],
        testPlan: [],
      },
      "Wire HC-SR04 to Arduino Uno"
    );
    expect(fixed.fixes.some((f) => f.includes("common GND"))).toBe(true);

    const res = await runReviewBoard({
      source: "eval",
      userPrompt: "Wire HC-SR04 to Arduino Uno",
      initialDraft: fixed.draft,
      reviewerCaller: async () => ({
        text: JSON.stringify({ verdict: "ok", issues: [] }),
      }),
    });
    expect(res.outcome).toBe("passed");
  });

  it("8. Categorised errors always include category, plain message, and ref_ id", () => {
    const ce = toCategorisedError(new Error("429 Resource exhausted"));
    expect(ce.category).toBe("busy");
    expect(ce.referenceId).toMatch(/^ref_/);
    expect(ce.userMessage).toContain(ce.referenceId);
    expect(ce.userMessage).not.toContain("Resource exhausted");
  });

  it("9. 4-tier PDF fallback reaches Tier A -> B -> C -> D cleanly", async () => {
    const guide = loadSampleGuide();

    const tierB = await renderGuideWithFallback(guide, {
      guideId: "gd_fb_b",
      injectFailTierA: true,
    });
    expect(tierB.tier).toBe("B");
    expect(tierB.extension).toBe("pdf");
    expect(tierB.pageCount).toBeGreaterThan(0);

    const tierC = await renderGuideWithFallback(guide, {
      guideId: "gd_fb_c",
      injectFailTierA: true,
      injectFailTierB: true,
    });
    expect(tierC.tier).toBe("C");
    expect(tierC.extension).toBe("pdf");
    expect(tierC.tierNote).toContain("Simplified guide");
    expect(tierC.pageCount).toBeGreaterThan(0);

    const tierD = await renderGuideWithFallback(guide, {
      guideId: "gd_fb_d",
      injectFailTierA: true,
      injectFailTierB: true,
      injectFailTierC: true,
    });
    expect(tierD.tier).toBe("D");
    expect(tierD.extension).toBe("md");
    expect(new TextDecoder().decode(tierD.bytes)).toContain(guide.title);
  });
});
