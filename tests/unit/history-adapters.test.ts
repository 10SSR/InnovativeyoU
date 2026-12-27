import { describe, expect, it } from "vitest";
import { conceptStudioAdapter } from "@/lib/history/adapters/concept-studio";
import { circuitSimAdapter } from "@/lib/history/adapters/circuit-sim";
import { pcbStudioAdapter } from "@/lib/history/adapters/pcb-studio";
import { printPrepAdapter } from "@/lib/history/adapters/print-prep";
import { blocksAdapter } from "@/lib/history/adapters/blocks";
import { dxfExportAdapter } from "@/lib/history/adapters/dxf-export";
import { reportAdapter } from "@/lib/history/adapters/report";
import { listHistoryAdapters, SKIPPED_HISTORY_TOOLS } from "@/lib/history/registry";
import { utf8ByteLength } from "@/lib/history/limits";
import { HISTORY_MAX_THUMBNAIL_BYTES } from "@/lib/history/types";
import { generateArchetypeSpec, getDefaultParams } from "@/lib/studio/archetypes";
import { createEmptyProject } from "@/lib/pcb/types";

describe("History Registry & Adapters", () => {
  it("registers 9 adapters and documents skipped tools with reasons", () => {
    const adapters = listHistoryAdapters();
    expect(adapters.length).toBe(9);
    expect(adapters.map((a) => a.tool)).toContain("concept-studio");
    expect(adapters.map((a) => a.tool)).toContain("ask-iu");
    expect(adapters.map((a) => a.tool)).toContain("pdf-guides");
    expect(adapters.map((a) => a.tool)).toContain("circuit-sim");
    expect(adapters.map((a) => a.tool)).toContain("pcb-studio");
    expect(SKIPPED_HISTORY_TOOLS.length).toBeGreaterThanOrEqual(5);
    for (const skipped of SKIPPED_HISTORY_TOOLS) {
      expect(skipped.reason.length).toBeGreaterThan(10);
    }
  });

  it("generates small SVG thumbnails (<= 40 KB) for Concept Studio, Circuit Sim, PCB Studio, DXF", () => {
    const arch = generateArchetypeSpec("quadcopter", getDefaultParams("quadcopter"));
    const now = new Date().toISOString();
    const csThumb = conceptStudioAdapter.makeThumbnail?.({
      project: {
        id: "cs_1",
        ownerUid: "u1",
        title: arch.spec.title,
        status: "draft",
        currentVersion: 1,
        approvedVersion: null,
        thumbnailUrl: null,
        createdAt: now,
        updatedAt: now,
      },
      versions: [
        { version: 1, spec: arch.spec, changeNote: "init", createdBy: "planner", createdAt: now },
      ],
      activeVersionNum: 1,
      mainMode: "drawing",
      leftTab: "parts",
      mobileTab: "drawing",
    });
    expect(csThumb).toMatch(/^data:image\/svg\+xml/);
    expect(utf8ByteLength(csThumb!)).toBeLessThanOrEqual(HISTORY_MAX_THUMBNAIL_BYTES);

    const dxfThumb = dxfExportAdapter.makeThumbnail?.({
      title: "Plate",
      widthMm: 160,
      heightMm: 100,
      holeDiaMm: 3.2,
      insetMm: 8,
      kerfMm: 0.15,
    });
    expect(dxfThumb).toMatch(/^data:image\/svg\+xml/);

    const pcbThumb = pcbStudioAdapter.makeThumbnail?.({
      project: createEmptyProject("Sensor Board"),
      activeTab: "pcb",
      unit: "mm",
      gridMm: 1.27,
    });
    expect(pcbThumb).toMatch(/^data:image\/svg\+xml/);

    const ciThumb = circuitSimAdapter.makeThumbnail?.({
      name: "LED Test",
      board: "uno",
      hexCode: "",
      parts: [
        { id: "p1", kind: "uno", x: 10, y: 10, rotation: 0, flipped: false, props: {} },
        { id: "p2", kind: "led", x: 120, y: 40, rotation: 0, flipped: false, props: { ledColor: "red" } },
      ],
      exampleId: null,
      wires: [
        {
          id: "w1",
          color: "#ef4444",
          from: { partId: "p1", pinId: "D13" },
          to: { partId: "p2", pinId: "anode" },
          bendPoints: [],
        },
      ],
    });
    expect(ciThumb).toMatch(/^data:image\/svg\+xml/);
  });

  it("migrates older schemaVersion payloads cleanly across tools", () => {
    const arch = generateArchetypeSpec("rc_car", getDefaultParams("rc_car"));
    // Legacy Concept Studio v1 payload had only `{ spec, title }`
    const csMigrated = conceptStudioAdapter.migrate(
      { title: "Legacy Rover", spec: arch.spec },
      1
    );
    expect(csMigrated.project.title).toBe("Legacy Rover");
    expect(csMigrated.versions).toHaveLength(1);
    expect(csMigrated.mainMode).toBe("drawing");
    expect(csMigrated.leftTab).toBe("parts");

    // Legacy Circuit Sim missing bendPoints & hexCode
    const ciMigrated = circuitSimAdapter.migrate(
      {
        name: "Old LED",
        parts: [],
        wires: [{ id: "w1", color: "#fff", from: { partId: "a", pinId: "1" }, to: { partId: "b", pinId: "2" } }],
      },
      0
    );
    expect(ciMigrated.wires[0]?.bendPoints).toEqual([]);
    expect(ciMigrated.board).toBe("uno");

    // Legacy PCB Studio stored directly as raw PcbStudioProject without wrapper
    const pcbMigrated = pcbStudioAdapter.migrate(createEmptyProject("Raw Old PCB"), 0);
    expect(pcbMigrated.project.name).toBe("Raw Old PCB");
    expect(pcbMigrated.unit).toBe("mm");

    // Other adapters tolerate partial old data
    expect(printPrepAdapter.migrate({ params: { widthMm: 90 } }, 0).params.widthMm).toBe(90);
    expect(blocksAdapter.migrate({ lang: "micropython" }, 0).lang).toBe("micropython");
    expect(dxfExportAdapter.migrate({ widthMm: 200 }, 0).widthMm).toBe(200);
    expect(reportAdapter.migrate({ title: "Old Viva" }, 0).title).toBe("Old Viva");
  });
});
