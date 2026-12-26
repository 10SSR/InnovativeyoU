import type { Guide } from "@/lib/guides/schema";
import {
  runDeterministicChecks,
  type CatalogueItemFact,
} from "./deterministic-checks";
import type { DeterministicReport, StructuredDraft } from "./types";

/**
 * Converts a structured PDF Guide into a Review Board StructuredDraft
 * so the exact same deterministic checks run across PDF guides.
 */
export function guideToStructuredDraft(guide: Guide): StructuredDraft {
  return {
    answerMarkdown: guide.summary,
    assumptions: guide.skillsNeeded ?? [],
    hazards: (guide.safety ?? []).map((s) => ({
      type:
        /lipo|li-?ion|lithium|18650|charg/i.test(s.text)
          ? "lipo_charging"
          : /mains|220v|230v|240v|110v/i.test(s.text)
            ? "mains_voltage"
            : /prop|esc|blade|rotat/i.test(s.text)
              ? "rotating_parts"
              : /heat|hot|burn/i.test(s.text)
                ? "heat"
                : /fume|ventilat/i.test(s.text)
                  ? "fumes"
                  : /polarity/i.test(s.text)
                    ? "polarity"
                    : "other",
      note: s.text,
    })),
    parts: (guide.parts ?? []).map((p, idx) => ({
      key: p.id || `part_${idx + 1}`,
      name: p.name,
      sku: p.sku ?? null,
      qty: p.qty,
      role: p.role,
      inCatalogue: p.inCatalogue,
    })),
    wiring: (guide.wiringTable ?? []).map((w) => ({
      from: { part: w.fromPart, pin: w.fromPin },
      to: { part: w.toPart, pin: w.toPin },
      signal:
        w.role === "power"
          ? "power"
          : w.role === "ground"
            ? "ground"
            : "other",
      note: w.note ?? "",
    })),
    power: [],
    code: (guide.code ?? []).map((c) => ({
      language: c.language,
      filename: c.filename,
      content: c.content,
    })),
    steps: (guide.steps ?? []).map((s) => ({
      n: s.n,
      title: s.title,
      body: s.instruction.join(" "),
    })),
    testPlan: (guide.steps ?? [])
      .filter((s) => Boolean(s.check))
      .map((s) => ({
        check: `Step ${s.n}: ${s.title}`,
        expected: s.check,
      })),
  };
}

/**
 * Whole-document check before rendering a PDF guide:
 * - step numbers continuous starting from 1
 * - no leftover placeholders (TODO, TBD, [insert], lorem ipsum)
 * - all Review Board deterministic checks pass
 */
export function runGuideWholeDocumentCheck(
  guide: Guide,
  catalogueItems: CatalogueItemFact[] = []
): DeterministicReport {
  const draft = guideToStructuredDraft(guide);
  const base = runDeterministicChecks(draft, {
    tier: 3,
    userPrompt: `${guide.title} ${guide.summary}`,
    catalogueItems,
    requirePdfCompleteness: true,
  });

  const extraChecks = [...base.checks];

  // Continuous step numbering
  const stepNums = guide.steps.map((s) => s.n);
  const continuous = stepNums.every((n, idx) => n === idx + 1);
  extraChecks.push({
    id: "pdf_step_numbering",
    label: "Step numbering continuity",
    status: continuous ? "pass" : "fail",
    explanation: continuous
      ? `Steps are numbered continuously (1 to ${stepNums.length}).`
      : `Step numbers are not continuous: [${stepNums.join(", ")}].`,
    fixHint: "Renumber steps sequentially starting from 1.",
    autoFixable: true,
  });

  // Leftover placeholder check
  const rawText = JSON.stringify({
    title: guide.title,
    summary: guide.summary,
    steps: guide.steps.map((s) => s.instruction),
  });
  const hasPlaceholder = /\b(TODO|TBD|lorem ipsum)\b|\[insert\s+[^\]]+\]/i.test(rawText);
  extraChecks.push({
    id: "pdf_no_placeholders",
    label: "No leftover placeholders",
    status: hasPlaceholder ? "fail" : "pass",
    explanation: hasPlaceholder
      ? "Guide contains unfinished placeholder text (TODO/TBD/[insert ...])."
      : "No leftover placeholder text found.",
    fixHint: "Replace placeholder text with concrete engineering instructions.",
    autoFixable: true,
  });

  let failedCount = 0;
  let warnCount = 0;
  let passedCount = 0;
  let skippedCount = 0;
  for (const c of extraChecks) {
    if (c.status === "fail") failedCount++;
    else if (c.status === "warn") warnCount++;
    else if (c.status === "pass") passedCount++;
    else skippedCount++;
  }

  return {
    checks: extraChecks,
    failedCount,
    warnCount,
    passedCount,
    skippedCount,
    allPassed: failedCount === 0,
  };
}
