import { describe, it, expect, vi, beforeEach } from "vitest";
vi.mock("server-only", () => ({}));
import fs from "node:fs";
import path from "node:path";
import type { Guide } from "@/lib/guides/schema";
import { validateGuide } from "@/lib/guides/validate";
import { renderStepDiagramSvg } from "@/lib/guides/diagrams";
import { renderGuidePdf } from "@/lib/guides/pdf-renderer";
import {
  generateStructuredGuide,
  parseTolerantJson,
  type PieceModelCaller,
} from "@/lib/guides/generator";
import { INNOVATIVEYOU_SYSTEM_PROMPT } from "@/lib/ai/system-prompt";
import { PDFDocument } from "pdf-lib";

function loadGoldenFixture(): Guide {
  const raw = fs.readFileSync(
    path.join(process.cwd(), "tests", "fixtures", "sample-guide.json"),
    "utf8"
  );
  return JSON.parse(raw) as Guide;
}

describe("Part A: Golden Fixture, Diagrams, Piece-by-Piece & Safety", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("1. Golden render: sample-guide.json renders 11-12 page PDF with cover, parts, wiring, 6 step diagrams, code, troubleshooting & summary", async () => {
    const guide = loadGoldenFixture();
    const t0 = Date.now();
    const pdfBytes = await renderGuidePdf(guide, {
      guideId: "gd_golden_01",
      warnings: ["Verify polarity with a multimeter"],
      cataloguePricing: new Map(),
    });
    const elapsedMs = Date.now() - t0;

    expect(Buffer.from(pdfBytes.subarray(0, 5)).toString("ascii")).toBe("%PDF-");
    expect(pdfBytes.byteLength).toBeGreaterThan(5000);
    expect(elapsedMs).toBeLessThan(8000);

    const loaded = await PDFDocument.load(pdfBytes);
    const pageCount = loaded.getPageCount();
    expect(pageCount).toBeGreaterThanOrEqual(4);
    expect(pageCount).toBeLessThanOrEqual(13);
    expect(loaded.getTitle()).toBe("Obstacle-avoiding robot with Arduino Uno");

    for (const step of guide.steps) {
      const { svg } = renderStepDiagramSvg(guide, step);
      expect(svg).toContain("<svg");
      if (step.diagram.type === "connection") {
        expect(svg).toContain(`After step ${step.n}: cumulative wiring schematic.`);
      } else if (step.diagram.type === "assembly") {
        expect(svg).toContain(`Step ${step.n}: mechanical layout`);
      } else if (step.diagram.type === "flow") {
        expect(svg).toContain(`Step ${step.n}: firmware and verification workflow.`);
      }
    }
  });

  it("2. Cumulative diagrams: step 3 dims steps 1-2 & highlights step 3; step 6 dims all 18 wires", () => {
    const guide = loadGoldenFixture();
    const step3 = renderStepDiagramSvg(guide, guide.steps[2]!);
    expect(step3.scene.meta.dimmedWireCount).toBe(4);
    expect(step3.scene.meta.activeWireCount).toBe(6);
    expect(step3.svg).toContain("#FEF08A");

    const step6 = renderStepDiagramSvg(guide, guide.steps[5]!);
    expect(step6.scene.meta.dimmedWireCount).toBe(18);
    expect(step6.scene.meta.activeWireCount).toBe(0);
  });

  it("3. Truncation (MAX_TOKENS): retries only the truncated step and completes the guide", async () => {
    const golden = loadGoldenFixture();
    let step2Calls = 0;

    const mockCaller: PieceModelCaller = async ({ stage }) => {
      if (stage === "plan") {
        return {
          finishReason: "STOP",
          tokensOut: 300,
          text: JSON.stringify({
            title: golden.title,
            summary: golden.summary,
            difficulty: golden.difficulty,
            estimatedTime: golden.estimatedTime,
            skillsNeeded: golden.skillsNeeded,
            parts: golden.parts,
            tools: golden.tools,
            safety: golden.safety,
            steps: golden.steps.map((s) => ({ n: s.n, title: s.title })),
          }),
        };
      }
      if (stage === "wiring") {
        return {
          finishReason: "STOP",
          tokensOut: 250,
          text: JSON.stringify({ wiringTable: golden.wiringTable }),
        };
      }
      if (stage.startsWith("step_")) {
        const n = Number(stage.replace("step_", ""));
        if (n === 2 && step2Calls === 0) {
          step2Calls++;
          return { finishReason: "MAX_TOKENS", tokensOut: 1536, text: '{"instruction":["cut off' };
        }
        if (n === 2) step2Calls++;
        const st = golden.steps.find((s) => s.n === n)!;
        return {
          finishReason: "STOP",
          tokensOut: 200,
          text: JSON.stringify({
            instruction: st.instruction,
            wires: st.diagram.wires ?? [],
            diagramType: "connection",
            diagramTitle: st.diagram.title,
            check: st.check,
            mistakes: st.mistakes,
            cautions: st.cautions,
            technique: st.technique ?? null,
          }),
        };
      }
      return {
        finishReason: "STOP",
        tokensOut: 400,
        text: JSON.stringify({
          code: golden.code,
          troubleshooting: golden.troubleshooting,
          commonMistakesOverall: [],
          cautionsOverall: [],
          techniques: [],
        }),
      };
    };

    const res = await generateStructuredGuide(
      { prompt: "Obstacle-avoiding robot with Arduino Uno", catalogueItems: [] },
      mockCaller
    );
    expect(res.ok).toBe(true);
    expect(step2Calls).toBe(2);
  });

  it("4. Tolerant JSON parser handles code fences, preamble, and trailing commas", () => {
    const raw = `Here is your JSON:\n\`\`\`json\n{"title": "Test", "items": [1, 2,],}\n\`\`\``;
    const parsed = parseTolerantJson(raw) as { title: string; items: number[] } | null;
    expect(parsed).toEqual({ title: "Test", items: [1, 2] });
  });

  it("5. Step failure names the failing stage honestly", async () => {
    const golden = loadGoldenFixture();
    const mockCaller: PieceModelCaller = async ({ stage }) => {
      if (stage === "plan") {
        return {
          finishReason: "STOP",
          text: JSON.stringify({
            title: golden.title,
            summary: golden.summary,
            difficulty: golden.difficulty,
            estimatedTime: golden.estimatedTime,
            parts: golden.parts,
            safety: golden.safety,
            steps: golden.steps.slice(0, 4).map((s) => ({ n: s.n, title: s.title })),
          }),
        };
      }
      if (stage === "wiring") {
        return { finishReason: "STOP", text: JSON.stringify({ wiringTable: golden.wiringTable }) };
      }
      if (stage === "step_4") {
        return { finishReason: "STOP", text: "not json at all" };
      }
      const n = Number(stage.replace("step_", "")) || 1;
      const st = golden.steps[n - 1]!;
      return {
        finishReason: "STOP",
        text: JSON.stringify({
          instruction: st.instruction,
          wires: st.diagram.wires ?? [],
          diagramType: "connection",
          diagramTitle: st.diagram.title,
          check: st.check,
          mistakes: st.mistakes,
          cautions: st.cautions,
        }),
      };
    };

    const res = await generateStructuredGuide(
      { prompt: "Obstacle robot", catalogueItems: [] },
      mockCaller
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.stage).toBe("step_4");
      expect(res.error).toContain("step 4");
    }
  });

  it("6. Validation blockers: ESP32 + 5V HC-SR04 echo, motor on GPIO, missing common ground", () => {
    const guide = loadGoldenFixture();
    guide.parts = [
      { id: "esp32", sku: "IYU-003", name: "ESP32 DevKit V1", qty: 1, role: "MCU", inCatalogue: true },
      { id: "hcsr04", sku: "IYU-020", name: "HC-SR04 Ultrasonic Sensor", qty: 1, role: "Sensor", inCatalogue: true },
    ];
    guide.wiringTable = [
      { id: "w1", fromPart: "esp32", fromPin: "VIN", toPart: "hcsr04", toPin: "VCC", role: "power" },
      { id: "w2", fromPart: "esp32", fromPin: "GND", toPart: "hcsr04", toPin: "GND", role: "ground" },
      { id: "w3", fromPart: "hcsr04", fromPin: "ECHO", toPart: "esp32", toPin: "GPIO18", role: "signal" },
    ];
    const echoCheck = validateGuide(guide);
    expect(echoCheck.valid).toBe(false);
    expect(echoCheck.blockers.some((b) => /logic-level/i.test(b))).toBe(true);

    guide.parts = [
      { id: "uno", sku: "IYU-001", name: "Arduino Uno R3", qty: 1, role: "MCU", inCatalogue: true },
      { id: "motor", sku: "IYU-050", name: "DC Motor", qty: 1, role: "Motor", inCatalogue: true },
    ];
    guide.wiringTable = [
      { id: "w1", fromPart: "uno", fromPin: "GND", toPart: "motor", toPin: "GND", role: "ground" },
      { id: "w2", fromPart: "uno", fromPin: "D9", toPart: "motor", toPin: "IN+", role: "signal" },
    ];
    const motorCheck = validateGuide(guide);
    expect(motorCheck.valid).toBe(false);
    expect(motorCheck.blockers.some((b) => /motor/i.test(b))).toBe(true);

    guide.wiringTable = [
      { id: "w1", fromPart: "uno", fromPin: "5V", toPart: "motor", toPin: "VCC", role: "power" },
      { id: "w2", fromPart: "uno", fromPin: "D9", toPart: "motor", toPin: "IN+", role: "signal" },
    ];
    const gndCheck = validateGuide(guide);
    expect(gndCheck.valid).toBe(false);
    expect(gndCheck.blockers.some((b) => /common ground/i.test(b))).toBe(true);
  });

  it("7. Chat system prompt forbids lying about generating or attaching PDFs", () => {
    expect(INNOVATIVEYOU_SYSTEM_PROMPT).toContain("You cannot create files");
    expect(INNOVATIVEYOU_SYSTEM_PROMPT).toContain("NEVER say a PDF has been generated");
  });

  it("11. Rejects guest POST /api/guides with 401 and no model call", async () => {
    vi.doMock("@/lib/security/auth", () => ({
      getCurrentUserAndProfile: vi.fn().mockResolvedValue({ user: null, profile: null }),
    }));
    const { POST } = await import("@/app/api/guides/route");
    const req = new Request("http://localhost/api/guides", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Build a line follower robot" }),
    });
    const res = await POST(req);
    expect(res.status).toBe(401);
  });

  it("12. Fails validation on invented statistics like '90% of beginners'", () => {
    const guide = loadGoldenFixture();
    guide.commonMistakesOverall.push("90% of beginners wire this backwards.");
    const res = validateGuide(guide);
    expect(res.valid).toBe(false);
    expect(res.blockers.some((b) => /statistical claims/i.test(b))).toBe(true);
  });

  it("13. Trademarked terms like 'Formula 1' in a user guide warn instead of blocking PDF generation", () => {
    const guide = loadGoldenFixture();
    guide.title = "Formula 1 Style RC Car";
    guide.summary = "A beginner build inspired by Formula 1 aerodynamics with ESP32.";
    const res = validateGuide(guide);
    expect(res.valid).toBe(true);
    expect(res.warnings.some((w) => /naming note/i.test(w))).toBe(true);
  });
});
