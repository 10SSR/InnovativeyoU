import type { FreeformShape } from "../spec-v2";
import type { ExtraKind } from "./types";

/**
 * Reusable extras library that the Designer or Critic can append to any vehicle/robot spec.
 */
export function buildExtraShapes(
  kind: ExtraKind,
  opts: { idPrefix?: string; lengthMm?: number; widthMm?: number; topY?: number; colorToken?: string } = {}
): FreeformShape[] {
  const p = opts.idPrefix ?? `ex_${kind}`;
  const len = opts.lengthMm ?? 220;
  const wid = opts.widthMm ?? 100;
  const topY = opts.topY ?? 52;
  const color = opts.colorToken ?? "dark";

  switch (kind) {
    case "fin":
      return [
        {
          id: `${p}_fin`,
          kind: "extrude",
          label: "Vertical Tail Fin",
          group: "aero",
          materialRole: "body",
          colorToken: color,
          position: [-len * 0.42, topY + 26, wid * 0.34],
          rotation: [0, 0, 0],
          size: [62, 48, 5],
          mirrorX: true,
          profile: [
            [-30, -24],
            [26, -24],
            [-6, 24],
            [-30, 12],
          ],
          depth: 5,
        },
      ];
    case "scoop":
      return [
        {
          id: `${p}_scoop`,
          kind: "wedge",
          label: "Roof Air Scoop",
          group: "aero",
          materialRole: "dark",
          colorToken: "dark",
          position: [len * 0.04, topY + 10, 0],
          rotation: [0, 0, 0],
          size: [46, 14, 24],
        },
      ];
    case "vent":
      return [
        {
          id: `${p}_vent`,
          kind: "box",
          label: "Side Cooling Vent",
          group: "aero",
          materialRole: "dark",
          colorToken: "dark",
          position: [-len * 0.08, Math.max(20, topY * 0.55), wid * 0.48],
          rotation: [0, 0, 0],
          size: [36, 10, 6],
          mirrorX: true,
        },
      ];
    case "spoiler":
      return [
        {
          id: `${p}_wing`,
          kind: "box",
          label: "Rear Wing Blade",
          group: "aero",
          materialRole: "accent",
          colorToken: "dark",
          position: [-len * 0.46, topY + 22, 0],
          rotation: [0, 0, -8],
          size: [28, 4, wid * 0.96],
        },
        {
          id: `${p}_pylon`,
          kind: "box",
          label: "Wing Pylon",
          group: "aero",
          materialRole: "dark",
          colorToken: "dark",
          position: [-len * 0.45, topY + 10, wid * 0.24],
          rotation: [0, 0, 0],
          size: [14, 22, 5],
          mirrorX: true,
        },
      ];
    case "canopy":
      return [
        {
          id: `${p}_canopy`,
          kind: "capsule",
          label: "Cockpit Canopy",
          group: "cabin",
          materialRole: "glass",
          colorToken: "glass",
          position: [len * 0.05, topY + 10, 0],
          rotation: [0, 0, 90],
          size: [28, len * 0.36, wid * 0.56],
        },
      ];
    case "skirt":
      return [
        {
          id: `${p}_skirt`,
          kind: "box",
          label: "Side Aero Skirt",
          group: "aero",
          materialRole: "dark",
          colorToken: "dark",
          position: [0, 14, wid * 0.52],
          rotation: [0, 0, 0],
          size: [len * 0.56, 7, 10],
          mirrorX: true,
        },
      ];
    case "light_bar":
      return [
        {
          id: `${p}_lbar`,
          kind: "box",
          label: "LED Light Bar",
          group: "lights",
          materialRole: "accent",
          colorToken: "accent",
          position: [len * 0.48, Math.max(18, topY * 0.42), 0],
          rotation: [0, 0, 0],
          size: [5, 7, wid * 0.72],
        },
      ];
    case "antenna":
      return [
        {
          id: `${p}_ant`,
          kind: "cylinder",
          label: "Telemetry Antenna",
          group: "electronics",
          materialRole: "metal",
          colorToken: "metal",
          position: [-len * 0.25, topY + 26, wid * 0.22],
          rotation: [0, 0, 0],
          size: [3, 46, 3],
        },
      ];
    case "guard":
      return [
        {
          id: `${p}_guard`,
          kind: "torus",
          label: "Protective Guard Ring",
          group: "protection",
          materialRole: "dark",
          colorToken: "dark",
          position: [0, topY, 0],
          rotation: [0, 0, 0],
          size: [wid * 1.1, 8, wid * 1.1],
        },
      ];
    case "bumper":
      return [
        {
          id: `${p}_bumper`,
          kind: "box",
          label: "Front Bumper Bar",
          group: "body",
          materialRole: "dark",
          colorToken: "dark",
          position: [len * 0.5, 22, 0],
          rotation: [0, 0, 0],
          size: [14, 14, wid * 0.96],
        },
      ];
  }
}
