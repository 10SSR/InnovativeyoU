/**
 * Pure-JS code indentation normaliser & balanced-brace syntax check for PDF code blocks.
 * Ensures code never loses indentation inside PDFs and flags unbalanced braces.
 */
export function formatCodeForPdf(raw: string): {
  lines: Array<{ n: number; text: string }>;
  balancedBraces: boolean;
} {
  const rawLines = raw.replace(/\r\n/g, "\n").replace(/\t/g, "  ").split("\n");
  let indent = 0;
  let braceBalance = 0;
  const formatted: Array<{ n: number; text: string }> = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i]!.trim();
    if (!line) {
      formatted.push({ n: i + 1, text: "" });
      continue;
    }

    const startsWithClose = /^[}\])]/.test(line);
    const effectiveIndent = Math.max(0, indent - (startsWithClose ? 1 : 0));
    const padded = `${"  ".repeat(effectiveIndent)}${line}`;
    formatted.push({ n: i + 1, text: padded });

    // Update brace balance ignoring strings/comments crudely
    const stripped = line
      .replace(/\/\/.*$/, "")
      .replace(/"(?:\\.|[^"\\])*"/g, "");
    const opens = (stripped.match(/\{/g) ?? []).length;
    const closes = (stripped.match(/\}/g) ?? []).length;
    braceBalance += opens - closes;
    indent = Math.max(0, indent + opens - closes);
  }

  return {
    lines: formatted,
    balancedBraces: braceBalance === 0,
  };
}
