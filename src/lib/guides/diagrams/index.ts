import type { Guide, GuideStep } from "../schema";
import { buildDiagramScene, DIAGRAM_CAPTION, resolvePartDisplayName } from "./scene";
import type { DiagramScene, SceneElement } from "./types";

export type { DiagramScene, SceneElement };
export { buildDiagramScene, DIAGRAM_CAPTION, resolvePartDisplayName };

function escXml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function renderElement(el: SceneElement): string {
  const opacityAttr = el.opacity !== undefined && el.opacity < 1 ? ` opacity="${el.opacity}"` : "";
  switch (el.kind) {
    case "rect": {
      const rx = el.rx ? ` rx="${el.rx}"` : "";
      const fill = el.fill ?? "none";
      const stroke = el.stroke && el.stroke !== "none" ? ` stroke="${el.stroke}"` : "";
      const sw = el.strokeWidth ? ` stroke-width="${el.strokeWidth}"` : "";
      const dash = el.dash ? ` stroke-dasharray="${el.dash.join(" ")}"` : "";
      return `<rect x="${el.x}" y="${el.y}" width="${el.w}" height="${el.h}"${rx} fill="${fill}"${stroke}${sw}${dash}${opacityAttr} />`;
    }
    case "line": {
      const sw = el.strokeWidth ?? 1.5;
      const dash = el.dash ? ` stroke-dasharray="${el.dash.join(" ")}"` : "";
      return `<line x1="${el.x1}" y1="${el.y1}" x2="${el.x2}" y2="${el.y2}" stroke="${el.stroke}" stroke-width="${sw}"${dash}${opacityAttr} />`;
    }
    case "polyline": {
      const pts = el.points.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
      const sw = el.strokeWidth ?? 1.5;
      const dash = el.dash ? ` stroke-dasharray="${el.dash.join(" ")}"` : "";
      return `<polyline points="${pts}" fill="none" stroke="${el.stroke}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"${dash}${opacityAttr} />`;
    }
    case "circle": {
      const fill = el.fill ?? "none";
      const stroke = el.stroke ? ` stroke="${el.stroke}"` : "";
      const sw = el.strokeWidth ? ` stroke-width="${el.strokeWidth}"` : "";
      return `<circle cx="${el.cx}" cy="${el.cy}" r="${el.r}" fill="${fill}"${stroke}${sw}${opacityAttr} />`;
    }
    case "text": {
      const anchor = el.anchor ? ` text-anchor="${el.anchor}"` : "";
      const weight = el.weight === "bold" ? ` font-weight="700"` : "";
      return `<text x="${el.x}" y="${el.y}" font-family="Inter, system-ui, sans-serif" font-size="${el.size}" fill="${el.color}"${weight}${anchor}${opacityAttr}>${escXml(el.text)}</text>`;
    }
  }
}

export function sceneToSvg(scene: DiagramScene): string {
  const body = scene.elements.map(renderElement).join("\n  ");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${scene.width} ${scene.height}" width="100%" role="img" aria-label="${escXml(scene.title)}">`,
    `  <title>${escXml(scene.title)}</title>`,
    `  <desc>${escXml(scene.caption)}</desc>`,
    `  <rect x="0" y="0" width="${scene.width}" height="${scene.height}" rx="10" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1" />`,
    `  ${body}`,
    `</svg>`,
  ].join("\n");
}

export function renderStepDiagramSvg(guide: Guide, step: GuideStep): {
  svg: string;
  scene: DiagramScene;
} {
  const scene = buildDiagramScene(guide, step);
  return { svg: sceneToSvg(scene), scene };
}

export function buildFullWiringScene(guide: Guide): DiagramScene {
  const allIndices = guide.wiringTable.map((_, i) => i);
  const syntheticStep: GuideStep = {
    n: guide.steps.length + 1,
    title: "Complete Wiring Overview",
    instruction: ["Complete wiring overview"],
    diagram: {
      type: "connection",
      title: `${guide.title} — Complete Wiring Overview`,
      wiringIndices: allIndices,
    },
    check: "Verify all connections against the table.",
    mistakes: [],
    cautions: [],
  };
  return buildDiagramScene(guide, syntheticStep);
}
