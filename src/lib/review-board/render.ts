import type { StructuredDraft } from "./types";

/**
 * Deterministically renders user-facing Markdown FROM a StructuredDraft
 * so that the wiring table, parts list, and code the user sees are guaranteed
 * to match exactly what the Review Board checked.
 */
export function renderDraftToMarkdown(
  draft: StructuredDraft,
  extraCautions: string[] = []
): string {
  const sections: string[] = [];

  if (draft.answerMarkdown.trim()) {
    sections.push(draft.answerMarkdown.trim());
  }

  const allCautions = [
    ...draft.hazards.map((h) => h.note),
    ...extraCautions,
  ].filter(Boolean);
  const uniqueCautions = Array.from(new Set(allCautions));

  if (uniqueCautions.length > 0) {
    sections.push(
      `### Cautions\n${uniqueCautions.map((c) => `- **${c}**`).join("\n")}`
    );
  }

  if (draft.assumptions.length > 0) {
    sections.push(
      `### Assumptions\n${draft.assumptions.map((a) => `- ${a}`).join("\n")}`
    );
  }

  if (draft.parts.length > 0) {
    const shopLive = (process.env.SHOP_MODE ?? process.env.NEXT_PUBLIC_SHOP_MODE) === "live";
    const rows = draft.parts.map((p) => {
      const skuCell = p.sku ? `\`${p.sku}\`` : "—";
      if (!shopLive) {
        return `| ${p.qty}x | ${p.name} | ${p.role} | ${skuCell} | Coming soon |`;
      }
      const priceCell =
        p.priceInr != null && p.priceInr > 0 ? `₹${p.priceInr}` : "—";
      const availCell =
        p.availability === "available"
          ? "In stock"
          : p.availability === "coming_soon"
            ? "Coming soon"
            : p.availability === "not_sold" || p.inCatalogue === false
              ? "Not sold by us"
              : "Verify availability";
      return `| ${p.qty}x | ${p.name} | ${p.role} | ${skuCell} | ${priceCell} | ${availCell} |`;
    });
    sections.push(
      [
        "### Parts List",
        shopLive
          ? "| Qty | Part | Role | SKU | Price | Status |"
          : "| Qty | Part | Role | SKU | Status |",
        shopLive
          ? "| --- | --- | --- | --- | --- | --- |"
          : "| --- | --- | --- | --- | --- |",
        ...rows,
      ].join("\n")
    );
  }

  if (draft.wiring.length > 0) {
    const rows = draft.wiring.map((w) => {
      const volt = w.voltage ? `${w.voltage}` : "—";
      const note = w.note ? w.note.replace(/\|/g, "/") : "";
      return `| ${w.from.part} (${w.from.pin}) | ${w.to.part} (${w.to.pin}) | ${w.signal} | ${volt} | ${note} |`;
    });
    sections.push(
      [
        "### Wiring Table",
        "| From | To | Signal | Voltage | Notes |",
        "| --- | --- | --- | --- | --- |",
        ...rows,
      ].join("\n")
    );
  }

  if (draft.power.length > 0) {
    const rows = draft.power.map(
      (pw) =>
        `- **${pw.source}** (${pw.voltage || "voltage unspecified"}, max ${pw.maxCurrentA}A) → ${pw.loads.join(", ") || "loads unspecified"}`
    );
    sections.push(`### Power Budget\n${rows.join("\n")}`);
  }

  if (draft.steps.length > 0) {
    const stepLines = draft.steps
      .slice()
      .sort((a, b) => a.n - b.n)
      .map((s) => `${s.n}. **${s.title}:** ${s.body}`);
    sections.push(`### Build Steps\n${stepLines.join("\n")}`);
  }

  if (draft.code.length > 0) {
    for (const block of draft.code) {
      sections.push(
        `### Code: \`${block.filename}\`\n\`\`\`${block.language}\n${block.content.trim()}\n\`\`\``
      );
    }
  }

  if (draft.testPlan.length > 0) {
    const rows = draft.testPlan.map(
      (t) => `- **${t.check}** → Expected: ${t.expected}`
    );
    sections.push(`### Test Plan\n${rows.join("\n")}`);
  }

  return sections.join("\n\n");
}
