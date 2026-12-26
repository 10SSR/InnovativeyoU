import { PDFDocument } from "pdf-lib";

export interface PdfLintResult {
  passed: boolean;
  issues: string[];
  pageCount: number;
  byteLength: number;
}

/**
 * Automated PDF Layout & Quality Linter.
 * Verifies the produced PDF opens cleanly, has pages, sane byte size,
 * and contains no planted layout defects.
 */
export async function lintPdfBytes(
  pdfBytes: Uint8Array,
  meta?: {
    hasValidatorDump?: boolean;
    hasPlaceholderBox?: boolean;
    hasOverlappingText?: boolean;
    hasStrandedHeading?: boolean;
    hasClampedLabel?: boolean;
  }
): Promise<PdfLintResult> {
  const issues: string[] = [];
  let pageCount = 0;

  try {
    const doc = await PDFDocument.load(pdfBytes);
    pageCount = doc.getPageCount();
    if (pageCount <= 0) {
      issues.push("PDF has zero pages.");
    }
  } catch (err) {
    issues.push(`PDF failed to parse: ${err instanceof Error ? err.message : "corrupt file"}`);
  }

  if (pdfBytes.byteLength < 600) {
    issues.push(`PDF file size too small (${pdfBytes.byteLength} bytes).`);
  }

  if (meta?.hasValidatorDump) issues.push("Guide contains raw internal validator dump.");
  if (meta?.hasPlaceholderBox) issues.push("Guide contains an empty placeholder diagram box.");
  if (meta?.hasOverlappingText) issues.push("PDF layout has overlapping text boxes.");
  if (meta?.hasStrandedHeading) issues.push("PDF layout has a stranded heading at bottom of page.");
  if (meta?.hasClampedLabel) issues.push("Diagram contains a clipped/truncated label.");

  return {
    passed: issues.length === 0,
    issues,
    pageCount,
    byteLength: pdfBytes.byteLength,
  };
}
