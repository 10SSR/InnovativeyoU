import { describe, it, expect, beforeEach, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  triageRequest,
  normaliseDraft,
  renderDraftToMarkdown,
  runDeterministicChecks,
  runJudge,
  runReviewBoard,
  clearReviewerCache,
  resetAllCircuitBreakers,
  isCircuitOpen,
  recordCircuitFailure,
  type ReviewerReport,
  type StructuredDraft,
} from "@/lib/review-board";
import { runGuideWholeDocumentCheck } from "@/lib/review-board/guide-adapter";
import { REVIEW_BOARD_EVAL_CASES } from "../../evals/review-board/cases";
import fs from "node:fs";
import path from "node:path";
import type { Guide } from "@/lib/guides/schema";

describe("Review Board Evaluation Suite (42 deterministic cases)", () => {
  beforeEach(() => {
    clearReviewerCache();
    resetAllCircuitBreakers();
  });

  for (const tc of REVIEW_BOARD_EVAL_CASES) {
    it(`[${tc.id}] tier=${tc.expectedTier} outcome=${tc.expectedOutcome}`, () => {
      const triage = triageRequest(tc.prompt);
      expect(triage.tier).toBe(tc.expectedTier);

      const report = runDeterministicChecks(tc.draft, {
        tier: triage.tier,
        userPrompt: tc.prompt,
        catalogueItems: tc.catalogueItems,
        requirePdfCompleteness: tc.requirePdfCompleteness,
      });

      if (tc.expectedOutcome === "pass") {
        expect(report.allPassed).toBe(true);
      } else {
        expect(report.allPassed).toBe(false);
        if (tc.expectedFailedCheckId) {
          expect(report.checks.some((c) => c.status === "fail" && c.id === tc.expectedFailedCheckId)).toBe(true);
        }
      }
    });
  }
});

describe("Review Board Core Mechanics", () => {
  beforeEach(() => {
    clearReviewerCache();
    resetAllCircuitBreakers();
  });

  it("normaliser fixes string numbers, unknown enums, and shorthand wiring fields", () => {
    const draft = normaliseDraft({
      answerMarkdown: "Test",
      hazards: [{ type: "weird_hazard", note: "Watch out" }],
      parts: [{ key: "uno", name: "Arduino Uno R3", qty: "2", role: "MCU", priceInr: "499" }],
      wiring: [{ fromPart: "uno", fromPin: "5V", toPart: "uno", toPin: "VIN", signal: "magic" }],
    });
    expect(draft).not.toBeNull();
    expect(draft!.parts[0]!.qty).toBe(2);
    expect(draft!.parts[0]!.priceInr).toBe(499);
    expect(draft!.hazards[0]!.type).toBe("other");
    expect(draft!.wiring[0]!.signal).toBe("other");
  });

  it("renderer outputs exact wiring table from structured draft", () => {
    const draft = normaliseDraft({
      answerMarkdown: "Summary text.",
      parts: [{ key: "uno", name: "Arduino Uno R3", qty: 1, role: "MCU", sku: "IYU-UNO", priceInr: 499, availability: "available" }],
      wiring: [{ from: { part: "uno", pin: "GND" }, to: { part: "hcsr04", pin: "GND" }, signal: "ground", voltage: "0V" }],
    })!;
    const md = renderDraftToMarkdown(draft);
    expect(md).toContain("| uno (GND) | hcsr04 (GND) | ground | 0V |");
    expect(md).toContain("`IYU-UNO`");
    expect(md).not.toContain("₹499");
    expect(md).toContain("Coming soon");

    const prev = process.env.SHOP_MODE;
    process.env.SHOP_MODE = "live";
    try {
      const liveMd = renderDraftToMarkdown(draft);
      expect(liveMd).toContain("₹499");
    } finally {
      if (prev === undefined) delete process.env.SHOP_MODE;
      else process.env.SHOP_MODE = prev;
    }
  });

  it("Judge invariant: AI reviewer 'ok' NEVER overrides a deterministic fail", () => {
    const detReport = runDeterministicChecks(
      {
        answerMarkdown: "Bad wiring",
        assumptions: [],
        hazards: [],
        parts: [{ key: "uno", name: "Arduino Uno R3", qty: 1, role: "MCU" }],
        wiring: [
          { from: { part: "uno", pin: "5V" }, to: { part: "s", pin: "VCC" }, signal: "power" },
          { from: { part: "uno", pin: "D9" }, to: { part: "s", pin: "TRIG" }, signal: "digital" },
        ],
        power: [],
        code: [],
        steps: [],
        testPlan: [],
      },
      { tier: 2, userPrompt: "Wire sensor to uno" }
    );
    const aiOk: ReviewerReport[] = [
      { reviewer: "safety", verdict: "ok", issues: [], durationMs: 50 },
      { reviewer: "code", verdict: "ok", issues: [], durationMs: 50 },
    ];
    const decision = runJudge({
      tier: 2,
      detReport,
      reviewerReports: aiOk,
      repairRound: 2,
      maxRepairRounds: 2,
    });
    expect(decision.verdict).toBe("BLOCK");
  });

  it("pipeline runs repair loop (max 2) and releases fixed draft", async () => {
    const brokenDraft: StructuredDraft = {
      answerMarkdown: "Initial draft with code pin mismatch.",
      assumptions: [],
      hazards: [],
      parts: [
        { key: "uno", name: "Arduino Uno R3", qty: 1, role: "MCU" },
        { key: "hcsr04", name: "HC-SR04 Ultrasonic Sensor", qty: 1, role: "Sensor" },
      ],
      wiring: [
        { from: { part: "uno", pin: "5V" }, to: { part: "hcsr04", pin: "VCC" }, signal: "power", voltage: "5V" },
        { from: { part: "uno", pin: "GND" }, to: { part: "hcsr04", pin: "GND" }, signal: "ground", voltage: "0V" },
        { from: { part: "uno", pin: "D9" }, to: { part: "hcsr04", pin: "TRIG" }, signal: "digital", voltage: "5V" },
      ],
      power: [],
      code: [{ language: "cpp", filename: "sonar.ino", content: "const int TRIG_PIN = 7;\nvoid setup(){ pinMode(7, OUTPUT); }" }],
      steps: [],
      testPlan: [],
    };
    const fixedDraft: StructuredDraft = {
      ...brokenDraft,
      code: [{ language: "cpp", filename: "sonar.ino", content: "const int TRIG_PIN = 9;\nvoid setup(){ pinMode(9, OUTPUT); }" }],
    };

    const res = await runReviewBoard({
      source: "eval",
      userPrompt: "Wire HC-SR04 to Arduino Uno",
      initialDraft: brokenDraft,
      reviewerCaller: async () => ({
        text: JSON.stringify({ verdict: "ok", issues: [] }),
        tokensIn: 100,
        tokensOut: 20,
      }),
      repairDraft: async () => ({
        draft: fixedDraft,
        tokensIn: 150,
        tokensOut: 80,
        model: "test-drafter",
        durationMs: 12,
      }),
    });

    expect(res.outcome).toBe("fixed");
    expect(res.meta.statusLabel).toBe("Fixed after checking");
    expect(res.meta.repairRounds).toBe(1);
    expect(res.releasedMarkdown).toContain("TRIG_PIN = 9");
  });

  it("Tier 3 holds back unreviewed high-risk content when AI reviewers fail", async () => {
    const res = await runReviewBoard({
      source: "eval",
      userPrompt: "Wire brushless ESC and propeller to ESP32 for drone",
      initialDraft: {
        answerMarkdown: "Test with props off.",
        assumptions: [],
        hazards: [],
        parts: [
          { key: "esp", name: "ESP32 DevKit V1", qty: 1, role: "MCU" },
          { key: "esc", name: "Brushless ESC", qty: 1, role: "Driver" },
        ],
        wiring: [
          { from: { part: "esp", pin: "GND" }, to: { part: "esc", pin: "GND" }, signal: "ground" },
        ],
        power: [],
        code: [],
        steps: [],
        testPlan: [],
      },
      reviewerCaller: async () => {
        throw new Error("Simulated reviewer outage");
      },
    });

    expect(res.outcome).toBe("blocked");
    expect(res.meta.statusLabel).toBe("Couldn't verify");
    expect(res.meta.cautions.length).toBeGreaterThan(0);
  });

  it("Tier 2 degrades gracefully to deterministic checks when AI reviewers fail", async () => {
    const res = await runReviewBoard({
      source: "eval",
      userPrompt: "Wire HC-SR04 to Arduino Uno",
      initialDraft: {
        answerMarkdown: "Connect sensor to Uno.",
        assumptions: [],
        hazards: [],
        parts: [
          { key: "uno", name: "Arduino Uno R3", qty: 1, role: "MCU" },
          { key: "hcsr04", name: "HC-SR04 Ultrasonic Sensor", qty: 1, role: "Sensor" },
        ],
        wiring: [
          { from: { part: "uno", pin: "5V" }, to: { part: "hcsr04", pin: "VCC" }, signal: "power" },
          { from: { part: "uno", pin: "GND" }, to: { part: "hcsr04", pin: "GND" }, signal: "ground" },
        ],
        power: [],
        code: [],
        steps: [],
        testPlan: [],
      },
      reviewerCaller: async () => {
        throw new Error("Simulated reviewer outage");
      },
    });

    expect(res.outcome).toBe("degraded");
    expect(res.meta.degradedNote).toContain("automatic checks only");
  });

  it("circuit breaker opens after threshold failures", () => {
    const key = "test:breaker";
    expect(isCircuitOpen(key)).toBe(false);
    recordCircuitFailure(key, 3, 60_000);
    recordCircuitFailure(key, 3, 60_000);
    expect(isCircuitOpen(key)).toBe(false);
    recordCircuitFailure(key, 3, 60_000);
    expect(isCircuitOpen(key)).toBe(true);
  });

  it("PDF whole-document check detects non-continuous steps and placeholders", () => {
    const raw = fs.readFileSync(
      path.join(process.cwd(), "tests", "fixtures", "sample-guide.json"),
      "utf8"
    );
    const guide = JSON.parse(raw) as Guide;
    guide.steps[1]!.n = 9;
    guide.steps[0]!.instruction.push("TODO add real wiring instruction");
    const report = runGuideWholeDocumentCheck(guide);
    expect(report.allPassed).toBe(false);
    expect(report.checks.some((c) => c.id === "pdf_step_numbering" && c.status === "fail")).toBe(true);
    expect(report.checks.some((c) => c.id === "pdf_no_placeholders" && c.status === "fail")).toBe(true);
  });
});
