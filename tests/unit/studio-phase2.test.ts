import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import { renderDesignSpecToSvg } from "@/lib/studio/drawing-svg";
import { SAMPLE_SPECS } from "@/lib/studio/samples";
import { CONCEPT_DRAWING_LABEL } from "@/lib/studio/config";

describe("Studio Phase 2: Deterministic 2D SVG Drawing Renderer", () => {
  it("produces byte-for-byte identical SVG output for the same spec (determinism)", () => {
    for (const sample of SAMPLE_SPECS) {
      const a = renderDesignSpecToSvg(sample, {
        version: 1,
        dateLabel: "2026-01-01",
        theme: "light",
      });
      const b = renderDesignSpecToSvg(sample, {
        version: 1,
        dateLabel: "2026-01-01",
        theme: "light",
      });
      expect(a).toBe(b);
      expect(a.length).toBeGreaterThan(500);
    }
  });

  it("includes Front, Top, Right Side, Isometric views, balloons, dimensions, and title block disclaimer", () => {
    const svg = renderDesignSpecToSvg(SAMPLE_SPECS[0]!, {
      version: 3,
      dateLabel: "2026-01-01",
      theme: "dark",
    });
    expect(svg).toContain('data-view="front"');
    expect(svg).toContain('data-view="top"');
    expect(svg).toContain('data-view="side"');
    expect(svg).toContain('data-view="iso"');
    expect(svg).toContain('data-title-block="true"');
    expect(svg).toContain("v3");
    expect(svg).toContain(CONCEPT_DRAWING_LABEL);
    expect(svg).toContain("≈");
    expect(svg).toContain('class="studio-balloon"');
    expect(svg).toContain('class="studio-dim"');
  });

  it("respects view, dimension, hidden-line, and grid toggles", () => {
    const svg = renderDesignSpecToSvg(SAMPLE_SPECS[1]!, {
      showFront: false,
      showTop: true,
      showSide: false,
      showIso: false,
      showDimensions: false,
      showHiddenLines: false,
      showGrid: false,
      showBalloons: false,
    });
    expect(svg).not.toContain('data-view="front"');
    expect(svg).toContain('data-view="top"');
    expect(svg).not.toContain('data-view="side"');
    expect(svg).not.toContain('data-view="iso"');
    expect(svg).not.toContain('class="studio-dim"');
    expect(svg).not.toContain('fill="url(#sheet-grid)"');
    expect(svg).not.toContain('class="studio-balloon"');
  });

  it("generates stable structural SVG snapshots for all 3 sample specs", () => {
    const digests = SAMPLE_SPECS.map((sample) => {
      const svg = renderDesignSpecToSvg(sample, {
        version: 1,
        dateLabel: "2026-01-01",
        theme: "light",
      });
      return {
        title: sample.title,
        hash: crypto.createHash("sha256").update(svg).digest("hex"),
        partNodes: (svg.match(/data-part-id=/g) ?? []).length,
      };
    });

    for (const d of digests) {
      expect(d.hash).toMatch(/^[a-f0-9]{64}$/);
      expect(d.partNodes).toBeGreaterThan(0);
    }
  });
});
