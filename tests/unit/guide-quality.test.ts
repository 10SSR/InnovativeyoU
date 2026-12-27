import { describe, it, expect } from "vitest";
import {
  isSafe3v3OutputTo5vLogicInput,
  checkPowerPathCompleteness,
  checkUnsupportedClaims,
  checkRcVehiclePromises,
  checkRegulatorHeadroom,
  sanitizeUnsupportedClaims,
  consolidateWarnings,
} from "@/lib/quality/checks";
import { BLUEPRINT_LIBRARY, matchBlueprint, blueprintToDraft } from "@/lib/quality/blueprints";
import { formatCodeForPdf } from "@/lib/quality/code-formatter";
import { lintPdfBytes } from "@/lib/quality/pdf-linter";
import { autoFixStructuredDraft } from "@/lib/reliability/auto-fixer";
import { renderGuideWithFallback } from "@/lib/reliability/pdf-fallback";
import { buildDiagramScene, resolvePartDisplayName } from "@/lib/guides/diagrams";
import { validateGuide } from "@/lib/guides/validate";
import fs from "node:fs";
import path from "node:path";
import type { Guide } from "@/lib/guides/schema";

describe("Guide Quality & Silent Self-Healing Suite", () => {
  it("1. Signal-direction check: ESP32 3.3V output -> L298N 5V logic input is NOT a mismatch", () => {
    expect(isSafe3v3OutputTo5vLogicInput("ESP32 DevKit V1", "GPIO26", "L298N Motor Driver", "IN1")).toBe(true);
    expect(isSafe3v3OutputTo5vLogicInput("ESP32 DevKit V1", "GPIO25", "L298N Motor Driver", "ENA")).toBe(true);
    expect(isSafe3v3OutputTo5vLogicInput("HC-SR04 Ultrasonic Sensor", "ECHO", "ESP32 DevKit V1", "GPIO18")).toBe(false);
  });

  it("2. Power-path completeness flags missing ESP32 VIN supply and auto-fixer adds it", () => {
    const draft = {
      answerMarkdown: "RC car build.",
      assumptions: [],
      hazards: [],
      parts: [
        { key: "esp32", name: "ESP32 DevKit V1", qty: 1, role: "MCU" },
        { key: "l298n", name: "L298N Motor Driver", qty: 1, role: "Driver" },
        { key: "batt", name: "2S LiPo Battery", qty: 1, role: "Battery" },
      ],
      wiring: [
        { from: { part: "batt", pin: "B+" }, to: { part: "l298n", pin: "12V" }, signal: "power" as const },
        { from: { part: "batt", pin: "GND" }, to: { part: "l298n", pin: "GND" }, signal: "ground" as const },
      ],
      power: [],
      code: [],
      steps: [],
      testPlan: [],
    };
    const check = checkPowerPathCompleteness(draft);
    expect(check.check.status).toBe("fail");

    const fixed = autoFixStructuredDraft(draft, "DODGE CHALLENGER RC CAR");
    expect(fixed.fixes.some((f) => /added power connection/i.test(f))).toBe(true);
    expect(checkPowerPathCompleteness(fixed.draft).check.status).toBe("pass");
  });

  it("3. Claims check catches unsupported 'optical isolation' on L298N", () => {
    const res = checkUnsupportedClaims({
      answerMarkdown: "The L298N drives the motors with optical isolation.",
      assumptions: [],
      hazards: [],
      parts: [{ key: "l298n", name: "L298N Motor Driver", qty: 1, role: "Driver" }],
      wiring: [],
      power: [],
      code: [],
      steps: [],
      testPlan: [],
    });
    expect(res.some((c) => c.id === "unsupported_claim_l298n_iso")).toBe(true);
  });

  it("4. Promise check catches missing steering/PWM/failsafe on RC car code", () => {
    const bad = checkRcVehiclePromises("Muscle-car style wireless RC vehicle", {
      answerMarkdown: "Web control.",
      assumptions: [],
      hazards: [],
      parts: [],
      wiring: [],
      power: [],
      code: [{ language: "cpp", filename: "rc.ino", content: "void setup(){} void loop(){}" }],
      steps: [],
      testPlan: [],
    });
    expect(bad[0]?.status).toBe("warn");
    expect(bad[0]?.explanation).toContain("left/right steering");
    expect(bad[0]?.explanation).toContain("PWM speed control");
    expect(bad[0]?.explanation).toContain("failsafe auto-stop");

    const bp = matchBlueprint("Muscle-car style wireless RC vehicle")!;
    const good = checkRcVehiclePromises("Muscle-car style wireless RC vehicle", {
      answerMarkdown: "Web control.",
      assumptions: [],
      hazards: [],
      parts: [],
      wiring: [],
      power: [],
      code: [{ language: "cpp", filename: "rc.ino", content: bp.firmwareTemplate }],
      steps: [],
      testPlan: [],
    });
    expect(good[0]?.status).toBe("pass");
  });

  it("5. Consolidates 6 unverified pinout warnings into 1 clean line", () => {
    const consolidated = consolidateWarnings([
      'Pinout for "Part A" is not verified in our database',
      'Pinout for "Part B" is not verified in our database',
      'Pinout for "Part C" is not verified in our database',
      'Pinout for "Part D" is not verified in our database',
      'Pinout for "Part E" is not verified in our database',
      'Pinout for "Part F" is not verified in our database',
    ]);
    expect(consolidated).toHaveLength(1);
    expect(consolidated[0]).toContain("Part A");
    expect(consolidated[0]).toContain("Part F");
  });

  it("6. Blueprint library ships 5 draft blueprints (NONE marked verified)", () => {
    expect(BLUEPRINT_LIBRARY.length).toBe(5);
    expect(BLUEPRINT_LIBRARY.every((b) => b.status === "draft")).toBe(true);
    expect(matchBlueprint("DODGE CHALLENGER RC CAR")).not.toBeNull();
  });

  it("7. Code formatter preserves indentation, line numbers, and detects unbalanced braces", () => {
    const res = formatCodeForPdf("void setup() {\npinMode(2, OUTPUT);\n}");
    expect(res.balancedBraces).toBe(true);
    expect(res.lines[1]!.text).toBe("  pinMode(2, OUTPUT);");

    const broken = formatCodeForPdf("void setup() {\npinMode(2, OUTPUT);");
    expect(broken.balancedBraces).toBe(false);
  });

  it("8. PDF layout linter catches planted defects and passes clean PDFs", async () => {
    const sample = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "tests", "fixtures", "sample-guide.json"), "utf8")
    ) as Guide;
    const rendered = await renderGuideWithFallback(sample, { guideId: "gd_lint_01" });
    const clean = await lintPdfBytes(rendered.bytes);
    expect(clean.passed).toBe(true);

    const dirty = await lintPdfBytes(rendered.bytes, {
      hasOverlappingText: true,
      hasStrandedHeading: true,
      hasPlaceholderBox: true,
    });
    expect(dirty.passed).toBe(false);
    expect(dirty.issues.length).toBe(3);

    // Save real rendered PDF proof under docs/workspace/guide-proof/
    const proofDir = path.join(process.cwd(), "docs", "workspace", "guide-proof");
    fs.mkdirSync(proofDir, { recursive: true });
    fs.writeFileSync(path.join(proofDir, "sample-guide-after.pdf"), rendered.bytes);
  });

  it("9. Sanitizer removes unsupported 'optical isolation' claim on L298N", () => {
    const res = sanitizeUnsupportedClaims("The L298N drives the motors with optical isolation.");
    expect(res.text).not.toMatch(/optical isolation/i);
    expect(res.removed.length).toBeGreaterThan(0);
  });

  it("10. Regulator headroom check flags L298N + 2S LiPo as unverified datasheet note", () => {
    const res = checkRegulatorHeadroom({
      answerMarkdown: "2S LiPo RC car",
      assumptions: [],
      hazards: [],
      parts: [
        { key: "l298n", name: "L298N Motor Driver", qty: 1, role: "Driver" },
        { key: "batt", name: "2S LiPo 7.4V Battery", qty: 1, role: "Battery" },
      ],
      wiring: [],
      power: [],
      code: [],
      steps: [],
      testPlan: [],
    });
    expect(res.length).toBe(1);
    expect(res[0]?.id).toBe("regulator_headroom");
    expect(res[0]?.explanation).toMatch(/verified: false/i);
  });

  it("11. Diagram engine resolves human names, avoids empty placeholder boxes, and uses accurate captions", () => {
    const sample = JSON.parse(
      fs.readFileSync(path.join(process.cwd(), "tests", "fixtures", "sample-guide.json"), "utf8")
    ) as Guide;
    expect(resolvePartDisplayName(sample.parts[0]!.id ?? sample.parts[0]!.name, sample.parts)).toBe(
      sample.parts[0]!.name
    );
    const asmScene = buildDiagramScene(sample, {
      n: 2,
      title: "Mount motors to chassis",
      instruction: ["Attach BO motors with M3 screws", "Seat wheels firmly on axles"],
      diagram: { type: "assembly", title: "Chassis assembly" },
      check: "Motors spin freely.",
      mistakes: [],
      cautions: [],
    });
    expect(asmScene.caption).not.toMatch(/how your wiring looks now/i);
    expect(asmScene.elements.some((e) => e.kind === "text" && e.text.includes("Sub-step 1"))).toBe(true);
  });

  it("12. validateGuide allows ESP32 3.3V output -> L298N IN1 and consolidates warnings", () => {
    const bp = blueprintToDraft(matchBlueprint("DODGE CHALLENGER RC CAR")!);
    const guide: Guide = {
      title: "2WD Wireless RC Car",
      summary: "ESP32 RC car with L298N driver.",
      difficulty: "beginner",
      estimatedTime: "2 hours",
      skillsNeeded: [],
      parts: [
        { id: "esp32", name: "ESP32 DevKit V1", qty: 1, role: "MCU", inCatalogue: false, sku: null },
        { id: "l298n", name: "L298N Motor Driver", qty: 1, role: "Dual H-bridge Motor Driver", inCatalogue: false, sku: null },
        { id: "batt", name: "2S LiPo Battery", qty: 1, role: "Power supply", inCatalogue: false, sku: null },
      ],
      tools: [],
      safety: [{ level: "danger", text: "Use a proper LiPo charger with over-discharge protection.", appliesToSteps: [] }],
      wiringTable: [
        { fromPart: "esp32", fromPin: "GPIO26", toPart: "l298n", toPin: "IN1", role: "signal" },
        { fromPart: "esp32", fromPin: "GND", toPart: "l298n", toPin: "GND", role: "ground" },
        { fromPart: "l298n", fromPin: "5V", toPart: "esp32", toPin: "VIN", role: "power" },
      ],
      steps: bp.steps.map((s) => ({
        n: s.n,
        title: s.title,
        instruction: [s.body],
        diagram: { type: "connection", title: s.title },
        check: "Verify with multimeter.",
        mistakes: [],
        cautions: [],
      })),
      code: [],
      troubleshooting: [],
      commonMistakesOverall: [],
      cautionsOverall: [],
      techniques: [],
      sources: [],
      customPartsSuggested: [],
      generatedAt: new Date().toISOString(),
      modelId: "test",
      guideVersion: "1.0.0",
    };
    const res = validateGuide(guide);
    expect(res.valid).toBe(true);
    expect(res.blockers).toHaveLength(0);
    expect(res.warnings.length).toBeLessThanOrEqual(6);
  });
});
