import { describe, it, expect } from "vitest";
import {
  isSafe3v3OutputTo5vLogicInput,
  checkPowerPathCompleteness,
  checkUnsupportedClaims,
  checkRcVehiclePromises,
  consolidateWarnings,
} from "@/lib/quality/checks";
import { BLUEPRINT_LIBRARY, matchBlueprint } from "@/lib/quality/blueprints";
import { formatCodeForPdf } from "@/lib/quality/code-formatter";
import { lintPdfBytes } from "@/lib/quality/pdf-linter";
import { autoFixStructuredDraft } from "@/lib/reliability/auto-fixer";
import { renderGuideWithFallback } from "@/lib/reliability/pdf-fallback";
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
  });
});
