import type { Guide, GuidePart, GuideStep, GuideWiringRow } from "@/lib/guides/schema";
import {
  buildFullWiringScene,
  renderStepDiagramSvg,
  sceneToSvg,
  type DiagramScene,
} from "@/lib/guides/diagrams";
import type { DesignCheckBomPart, DesignCheckConnection } from "@/lib/workspace/rules";

const ROLE_TO_WIRE_ROLE: Record<DesignCheckConnection["role"], string> = {
  power: "power",
  ground: "ground",
  i2c: "sig_d",
  spi: "sig_b",
  uart: "sig_a",
  pwm: "sig_e",
  signal: "signal",
  other: "sig_c",
};

export function buildProjectWiringGuide(
  projectName: string,
  bomParts: DesignCheckBomPart[],
  connections: DesignCheckConnection[]
): Guide {
  const parts: GuidePart[] =
    bomParts.length > 0
      ? bomParts.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          qty: p.qty,
          role: p.pinData?.componentRole ?? p.role ?? "Component",
          inCatalogue: Boolean(p.sku),
        }))
      : [{ sku: null, name: projectName, qty: 1, role: "System", inCatalogue: false }];

  const stepGroups: { title: string; roles: Set<DesignCheckConnection["role"]> }[] = [
    { title: "Power & Ground Rails", roles: new Set(["power", "ground"]) },
    { title: "Bus & Communication Lines", roles: new Set(["i2c", "spi", "uart"]) },
    { title: "Signal & Actuator Lines", roles: new Set(["signal", "pwm", "other"]) },
  ];

  const wiringTable: GuideWiringRow[] = [];
  const steps: GuideStep[] = [];

  for (const group of stepGroups) {
    const groupConns = connections.filter((c) => group.roles.has(c.role));
    if (groupConns.length === 0) continue;

    const stepN = steps.length + 1;
    const indices: number[] = [];

    for (const c of groupConns) {
      const idx = wiringTable.length;
      indices.push(idx);
      wiringTable.push({
        id: c.id,
        fromPart: c.fromPart,
        fromPin: c.fromPin,
        toPart: c.toPart,
        toPin: c.toPin,
        role: ROLE_TO_WIRE_ROLE[c.role] ?? "signal",
        stepN,
      });
    }

    steps.push({
      n: stepN,
      title: group.title,
      instruction: groupConns.map(
        (c) => `Connect ${c.fromPart} (${c.fromPin}) to ${c.toPart} (${c.toPin}).`
      ),
      diagram: {
        type: "connection",
        title: `${projectName} — ${group.title}`,
        wiringIndices: indices,
      },
      check: "Verify continuity and polarity before powering.",
      mistakes: [],
      cautions: [],
    });
  }

  if (steps.length === 0) {
    steps.push({
      n: 1,
      title: "Initial Layout",
      instruction: ["Add wiring connections to populate the schematic diagram."],
      diagram: {
        type: "connection",
        title: `${projectName} — Wiring Overview`,
        wiringIndices: [],
      },
      check: "Verify all connections against datasheets.",
      mistakes: [],
      cautions: [],
    });
  }

  return {
    title: projectName,
    summary: `Wiring blueprint for ${projectName} generated from project BOM and connections.`,
    difficulty: "intermediate",
    estimatedTime: "30 mins",
    skillsNeeded: [],
    parts,
    tools: [],
    safety: [],
    steps,
    wiringTable,
    code: [],
    troubleshooting: [],
    commonMistakesOverall: [],
    cautionsOverall: [],
    techniques: [],
    sources: [],
    customPartsSuggested: [],
    generatedAt: new Date().toISOString(),
    modelId: "deterministic-workspace",
    guideVersion: "1.0.0",
  };
}

export function renderProjectWiringDiagram(
  projectName: string,
  bomParts: DesignCheckBomPart[],
  connections: DesignCheckConnection[],
  stepIndex: number | "full" = "full"
): {
  svg: string;
  scene: DiagramScene;
  guide: Guide;
  steps: { n: number; title: string }[];
} {
  const guide = buildProjectWiringGuide(projectName, bomParts, connections);
  const steps = guide.steps.map((s) => ({ n: s.n, title: s.title }));

  if (stepIndex !== "full" && guide.steps[stepIndex]) {
    const { svg, scene } = renderStepDiagramSvg(guide, guide.steps[stepIndex]!);
    return { svg, scene, guide, steps };
  }

  const scene = buildFullWiringScene(guide);
  const svg = sceneToSvg(scene);
  return { svg, scene, guide, steps };
}
