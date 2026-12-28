export type AssemblyGroup =
  | "frame"
  | "power"
  | "electronics"
  | "drivetrain"
  | "propulsion"
  | "body"
  | "payload"
  | "landing";

export type AssemblyLayer = "mechanical" | "electronics" | "body" | "wiring";

export type ExplodeRuleKind =
  | "fixed"
  | "stack"
  | "radial-along-arm"
  | "follow-parent"
  | "lateral"
  | "lift"
  | "retract"
  | "generic";

export interface ExplodeRule {
  kind: ExplodeRuleKind;
  axis: "x" | "y" | "z" | "radial";
  direction: 1 | -1;
  /** Assembly ordering for stacked / layered parts (negative = below anchor, positive = above). */
  order: number;
  /** Base clearance gap in mm at 100% explosion. */
  gap: number;
  /** Optional parent object ID (for `follow-parent`, e.g. propeller -> paired motor). */
  parentId?: string;
}

export interface PartAssemblyMeta {
  id: string;
  label: string;
  shortLabel: string;
  libraryKey: string;
  group: AssemblyGroup;
  layer: AssemblyLayer;
  isFreeformShape: boolean;
  explode: ExplodeRule;
}

export interface ExplodeOffsetResult {
  id: string;
  offset: [number, number, number];
  /** World-space assembled base center. */
  basePos: [number, number, number];
  /** World-space exploded position. */
  targetPos: [number, number, number];
  group: AssemblyGroup;
  layer: AssemblyLayer;
  ruleKind: ExplodeRuleKind;
}

export const ASSEMBLY_GROUP_LABELS: Record<AssemblyGroup, string> = {
  frame: "Frame & Structure",
  power: "Power & Battery",
  electronics: "Electronics",
  drivetrain: "Drivetrain & Wheels",
  propulsion: "Propulsion",
  body: "Body & Aero",
  payload: "Payload & Sensors",
  landing: "Landing Gear",
};
