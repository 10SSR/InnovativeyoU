import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { renderGuidePdf, type CataloguePartPricing } from "@/lib/guides/pdf-renderer";
import { lintPdfBytes } from "@/lib/quality/pdf-linter";
import type { Guide } from "@/lib/guides/schema";

export type PdfOutputTier = "A" | "B" | "C" | "D";

export interface PdfFallbackResult {
  tier: PdfOutputTier;
  tierNote: string;
  contentType: "application/pdf" | "text/markdown; charset=utf-8";
  extension: "pdf" | "md";
  bytes: Uint8Array;
  pageCount: number;
}

function sanitiseForStandardPdfFont(text: string): string {
  return text
    .replace(/₹/g, "Rs. ")
    .replace(/Ω/g, "ohm")
    .replace(/±/g, "+/-")
    .replace(/°/g, " deg")
    .replace(/[→↔←]/g, "->")
    .replace(/[•–—]/g, "-")
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[^\x20-\x7E\n]/g, " ");
}

function wrapText(text: string, maxChars: number): string[] {
  const clean = sanitiseForStandardPdfFont(text);
  const out: string[] = [];
  for (const para of clean.split(/\r?\n/)) {
    if (!para.trim()) {
      out.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let line = "";
    for (const w of words) {
      if ((line + " " + w).trim().length <= maxChars) {
        line = (line + " " + w).trim();
      } else {
        if (line) out.push(line);
        line = w.length > maxChars ? w.slice(0, maxChars) : w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

/**
 * Tier C: Pure pdf-lib simplified PDF using built-in Helvetica & Courier fonts.
 * Guaranteed zero dependency on custom font files or SVG diagrams.
 */
async function renderSimplifiedPdfTierC(guide: Guide, warnings: string[]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mono = await doc.embedFont(StandardFonts.Courier);

  let page = doc.addPage([595, 842]);
  let y = 795;

  const ensureSpace = (needed = 16) => {
    if (y < 52 + needed) {
      page = doc.addPage([595, 842]);
      y = 795;
    }
  };

  const drawHeading = (text: string, size = 14) => {
    ensureSpace(size + 12);
    page.drawText(sanitiseForStandardPdfFont(text), {
      x: 42,
      y,
      size,
      font: bold,
      color: rgb(0.08, 0.11, 0.18),
    });
    y -= size + 6;
  };

  const drawLines = (text: string, useMono = false, size = 9.5) => {
    const f = useMono ? mono : font;
    const maxChars = useMono ? 80 : 88;
    for (const line of wrapText(text, maxChars)) {
      ensureSpace(size + 5);
      if (line) {
        page.drawText(line, { x: 42, y, size, font: f, color: rgb(0.15, 0.18, 0.24) });
      }
      y -= size + 4;
    }
  };

  drawHeading(guide.title, 18);
  drawLines("Simplified guide: diagrams could not be drawn this time.");
  y -= 6;
  drawLines(guide.summary);
  y -= 8;

  if (guide.safety.length > 0 || warnings.length > 0) {
    drawHeading("Safety & Cautions", 12);
    for (const s of guide.safety) drawLines(`- [${s.level.toUpperCase()}] ${s.text}`);
    for (const w of warnings) drawLines(`- [NOTE] ${w}`);
    y -= 6;
  }

  drawHeading("Parts List", 12);
  for (const p of guide.parts) {
    drawLines(`- ${p.qty}x ${p.name} (${p.role})${p.sku ? ` [SKU: ${p.sku}]` : " [Not sold by us]"}`);
  }
  y -= 6;

  if (guide.wiringTable.length > 0) {
    drawHeading("Wiring Table", 12);
    for (const w of guide.wiringTable) {
      drawLines(`- ${w.fromPart} (${w.fromPin}) -> ${w.toPart} (${w.toPin}) [${w.role ?? "signal"}]${w.note ? ` - ${w.note}` : ""}`);
    }
    y -= 6;
  }

  drawHeading("Build Steps", 12);
  for (const st of guide.steps) {
    drawHeading(`Step ${st.n}: ${st.title}`, 10.5);
    for (const inst of st.instruction) drawLines(`  * ${inst}`);
    if (st.check) drawLines(`  Check: ${st.check}`);
    y -= 4;
  }

  if (guide.code.length > 0) {
    drawHeading("Code", 12);
    for (const c of guide.code) {
      drawLines(`${c.filename} (${c.language}):`);
      drawLines(c.content, true, 8);
      y -= 6;
    }
  }

  return doc.save();
}

/**
 * Tier D: Markdown file fallback when every PDF renderer path fails.
 */
export function renderGuideMarkdownTierD(guide: Guide, warnings: string[]): string {
  const lines: string[] = [
    `# ${guide.title}`,
    "",
    "> Text-only guide: PDF rendering was unavailable this time.",
    "",
    guide.summary,
    "",
    `- **Difficulty:** ${guide.difficulty}`,
    `- **Estimated time:** ${guide.estimatedTime}`,
    "",
  ];

  if (guide.safety.length > 0 || warnings.length > 0) {
    lines.push("## Safety & Cautions");
    for (const s of guide.safety) lines.push(`- **${s.level.toUpperCase()}:** ${s.text}`);
    for (const w of warnings) lines.push(`- **NOTE:** ${w}`);
    lines.push("");
  }

  lines.push("## Parts List");
  for (const p of guide.parts) {
    lines.push(`- ${p.qty}x ${p.name} (${p.role})${p.sku ? ` — \`${p.sku}\`` : " — Not sold by us"}`);
  }
  lines.push("");

  if (guide.wiringTable.length > 0) {
    lines.push("## Wiring Table", "| From | To | Role | Notes |", "| --- | --- | --- | --- |");
    for (const w of guide.wiringTable) {
      lines.push(`| ${w.fromPart} (${w.fromPin}) | ${w.toPart} (${w.toPin}) | ${w.role ?? "signal"} | ${w.note ?? ""} |`);
    }
    lines.push("");
  }

  lines.push("## Steps");
  for (const s of guide.steps) {
    lines.push(`### Step ${s.n}: ${s.title}`);
    for (const i of s.instruction) lines.push(`- ${i}`);
    if (s.check) lines.push(`- **Check:** ${s.check}`);
    lines.push("");
  }

  if (guide.code.length > 0) {
    lines.push("## Code");
    for (const c of guide.code) {
      lines.push(`### \`${c.filename}\``, `\`\`\`${c.language}`, c.content, "```", "");
    }
  }

  return lines.join("\n");
}

/**
 * Generates a guide artifact using 4-tier graceful fallback:
 * Tier A (full PDF) -> Tier B (PDF without optional warnings/diagrams) -> Tier C (pure pdf-lib simplified PDF) -> Tier D (Markdown).
 */
export async function renderGuideWithFallback(
  guide: Guide,
  opts: {
    guideId: string;
    warnings?: string[];
    cataloguePricing?: Map<string, CataloguePartPricing>;
    injectFailTierA?: boolean;
    injectFailTierB?: boolean;
    injectFailTierC?: boolean;
  }
): Promise<PdfFallbackResult> {
  const warnings = opts.warnings ?? [];

  // Tier A: Full guide via @react-pdf/renderer
  try {
    if (opts.injectFailTierA) throw new Error("Injected Tier A failure");
    const pdfBytes = await renderGuidePdf(guide, {
      guideId: opts.guideId,
      warnings,
      cataloguePricing: opts.cataloguePricing,
    });
    const lint = await lintPdfBytes(pdfBytes);
    if (!lint.passed) {
      throw new Error(`Rendered PDF failed lint: ${lint.issues.join("; ")}`);
    }
    return {
      tier: "A",
      tierNote: "Full step-by-step guide with diagrams.",
      contentType: "application/pdf",
      extension: "pdf",
      bytes: pdfBytes,
      pageCount: lint.pageCount,
    };
  } catch (errA) {
    console.warn("[pdf-fallback] Tier A failed:", errA instanceof Error ? errA.message : "unknown");
  }

  // Tier B: Retry @react-pdf/renderer with empty wiring diagrams (falls back to wiring table)
  try {
    if (opts.injectFailTierB) throw new Error("Injected Tier B failure");
    const safeGuide: Guide = {
      ...guide,
      steps: guide.steps.map((s) => ({
        ...s,
        diagram: { ...s.diagram, wires: [], wiringIndices: [] },
      })),
    };
    const pdfBytes = await renderGuidePdf(safeGuide, {
      guideId: opts.guideId,
      warnings: [...warnings, "Diagrams could not be rendered; follow the wiring table."],
      cataloguePricing: opts.cataloguePricing,
    });
    const parsed = await PDFDocument.load(pdfBytes);
    const pageCount = parsed.getPageCount();
    if (pageCount <= 0) throw new Error("Tier B PDF has 0 pages");
    return {
      tier: "B",
      tierNote: "Guide ready (diagrams replaced with wiring table).",
      contentType: "application/pdf",
      extension: "pdf",
      bytes: pdfBytes,
      pageCount,
    };
  } catch (errB) {
    console.warn("[pdf-fallback] Tier B failed:", errB instanceof Error ? errB.message : "unknown");
  }

  // Tier C: Simplified pure pdf-lib PDF (built-in Helvetica/Courier, zero external font files)
  try {
    if (opts.injectFailTierC) throw new Error("Injected Tier C failure");
    const pdfBytes = await renderSimplifiedPdfTierC(guide, warnings);
    const parsed = await PDFDocument.load(pdfBytes);
    return {
      tier: "C",
      tierNote: "Simplified guide: diagrams could not be drawn this time.",
      contentType: "application/pdf",
      extension: "pdf",
      bytes: pdfBytes,
      pageCount: parsed.getPageCount(),
    };
  } catch (errC) {
    console.warn("[pdf-fallback] Tier C failed:", errC instanceof Error ? errC.message : "unknown");
  }

  // Tier D: Markdown text file fallback
  const md = renderGuideMarkdownTierD(guide, warnings);
  return {
    tier: "D",
    tierNote: "Text-only Markdown guide: PDF layout was unavailable this time.",
    contentType: "text/markdown; charset=utf-8",
    extension: "md",
    bytes: new TextEncoder().encode(md),
    pageCount: 1,
  };
}
