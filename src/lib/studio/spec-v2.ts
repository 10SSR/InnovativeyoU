import crypto from "node:crypto";
import { z } from "zod";

export const PROVENANCE_RUNGS = ["ai", "ai_repaired", "archetype", "generic"] as const;
export type ProvenanceRung = (typeof PROVENANCE_RUNGS)[number];

export const specProvenanceSchema = z.object({
  rung: z.enum(PROVENANCE_RUNGS),
  reasons: z.array(z.string().max(120)).max(20).default([]),
  model: z.string().max(80).default("deterministic"),
  latencyMs: z.number().finite().min(0).default(0),
  attempts: z.number().int().min(0).default(0),
  requestId: z.string().max(64).default(""),
  cacheHit: z.boolean().default(false),
});

export type SpecProvenance = z.infer<typeof specProvenanceSchema>;

export const SHAPE_KINDS = [
  "box",
  "cylinder",
  "cone",
  "sphere",
  "capsule",
  "torus",
  "wedge",
  "extrude",
  "revolve",
  "loft",
] as const;
export type ShapeKind = (typeof SHAPE_KINDS)[number];

export const MATERIAL_ROLES = [
  "body",
  "glass",
  "dark",
  "accent",
  "metal",
  "rubber",
] as const;
export type MaterialRole = (typeof MATERIAL_ROLES)[number];

/**
 * Fixed design-token color palette for freeform body shapes (no brand logos/badges).
 */
export const SHAPE_COLOR_PALETTE: Record<string, string> = {
  body: "#334155",
  stealth: "#111827",
  silver: "#94a3b8",
  slate: "#475569",
  crimson: "#b91c1c",
  cobalt: "#1d4ed8",
  amber: "#d97706",
  olive: "#3f6212",
  sand: "#b45309",
  pearl: "#e2e8f0",
  teal: "#0f766e",
  glass: "#38bdf8",
  dark: "#0f172a",
  accent: "#f59e0b",
  metal: "#cbd5e1",
  rubber: "#18181b",
  carbon: "#1e293b",
  copper: "#b45309",
  skin_synth: "#64748b",
};

export const SHAPE_COLOR_TOKENS = Object.keys(SHAPE_COLOR_PALETTE);

const finiteNum = z.number().finite();
const dimNum = finiteNum.min(0.5).max(2000);
const posNum = finiteNum.min(-5000).max(5000);
const rotNum = finiteNum.min(-3600).max(3600);

export const shapeArraySchema = z.object({
  type: z.enum(["linear", "polar"]),
  count: z.number().int().min(1).max(16),
  offset: z.tuple([posNum, posNum, posNum]).optional(),
  radius: z.number().finite().min(0).max(1000).optional(),
  axis: z.enum(["x", "y", "z"]).optional(),
});

export const freeformShapeSchema = z.object({
  id: z.string().trim().min(1).max(48).regex(/^[a-zA-Z0-9_-]+$/),
  kind: z.enum(SHAPE_KINDS),
  label: z.string().trim().min(1).max(80),
  group: z.string().trim().min(1).max(48).default("body"),
  materialRole: z.enum(MATERIAL_ROLES).default("body"),
  colorToken: z.string().trim().min(1).max(32).default("body"),
  position: z.tuple([posNum, posNum, posNum]),
  rotation: z.tuple([rotNum, rotNum, rotNum]).default([0, 0, 0]),
  size: z.tuple([dimNum, dimNum, dimNum]),
  mirrorX: z.boolean().optional(),
  array: shapeArraySchema.optional(),
  /** 2D profile points for `extrude` ([x, y]) or `revolve` ([radius, y]). */
  profile: z.array(z.tuple([finiteNum, finiteNum])).max(64).optional(),
  depth: z.number().finite().min(0.5).max(2000).optional(),
  axis: z.enum(["x", "y", "z"]).optional(),
  /** Multi-section 3D rings for `loft`. */
  sections: z.array(z.array(z.tuple([finiteNum, finiteNum, finiteNum])).min(3).max(32)).max(16).optional(),
});

export type FreeformShape = z.infer<typeof freeformShapeSchema>;

export interface ShapeValidationIssue {
  severity: "BLOCK" | "FIXED" | "NOTE";
  path: string;
  message: string;
}

export const FAMILY_SIZE_RANGES: Record<string, { maxDimMm: number; symmetricX: boolean; grounded: boolean }> = {
  car: { maxDimMm: 900, symmetricX: true, grounded: true },
  drone: { maxDimMm: 1200, symmetricX: true, grounded: false },
  aircraft: { maxDimMm: 1500, symmetricX: true, grounded: false },
  hand: { maxDimMm: 600, symmetricX: false, grounded: false },
  robot_arm: { maxDimMm: 900, symmetricX: false, grounded: true },
  humanoid: { maxDimMm: 1200, symmetricX: true, grounded: true },
  quadruped: { maxDimMm: 900, symmetricX: true, grounded: true },
  hexapod: { maxDimMm: 900, symmetricX: true, grounded: true },
  tank_rover: { maxDimMm: 900, symmetricX: true, grounded: true },
  boat: { maxDimMm: 1400, symmetricX: true, grounded: true },
  rocket: { maxDimMm: 1800, symmetricX: true, grounded: true },
  plant_watering: { maxDimMm: 800, symmetricX: false, grounded: true },
  weather_station: { maxDimMm: 1200, symmetricX: false, grounded: true },
  smart_dustbin: { maxDimMm: 800, symmetricX: true, grounded: true },
  smart_lamp: { maxDimMm: 800, symmetricX: false, grounded: true },
  solar_tracker: { maxDimMm: 900, symmetricX: true, grounded: true },
  freeform: { maxDimMm: 1500, symmetricX: false, grounded: false },
};

const MAX_SHAPES = 120;

function clamp(n: number, min: number, max: number): { val: number; changed: boolean } {
  if (!Number.isFinite(n)) return { val: Math.max(min, Math.min(max, 20)), changed: true };
  if (n < min) return { val: min, changed: true };
  if (n > max) return { val: max, changed: true };
  return { val: Number(n.toFixed(2)), changed: false };
}

/**
 * Validates and deterministically auto-fixes a freeform body `shapes[]` array.
 * Returns severities: BLOCK / FIXED / NOTE.
 */
export function validateAndFixShapes(
  rawShapes: FreeformShape[],
  opts: { family?: string } = {}
): { shapes: FreeformShape[]; issues: ShapeValidationIssue[] } {
  const issues: ShapeValidationIssue[] = [];
  const familyRule = FAMILY_SIZE_RANGES[opts.family ?? "freeform"] ?? FAMILY_SIZE_RANGES.freeform!;
  let list = rawShapes;

  if (list.length > MAX_SHAPES) {
    issues.push({
      severity: "FIXED",
      path: "shapes",
      message: `Clamped shapes from ${list.length} to max ${MAX_SHAPES}.`,
    });
    list = list.slice(0, MAX_SHAPES);
  }

  const fixedShapes: FreeformShape[] = [];
  const seenIds = new Set<string>();
  let minBottomY = Infinity;

  for (let i = 0; i < list.length; i++) {
    const s = list[i]!;
    let id = s.id.replace(/[^a-zA-Z0-9_-]+/g, "_") || `s${i + 1}`;
    if (seenIds.has(id)) {
      let n = 2;
      while (seenIds.has(`${id}_${n}`)) n++;
      id = `${id}_${n}`;
      issues.push({ severity: "FIXED", path: `shapes.${i}.id`, message: `Renamed duplicate shape id to "${id}".` });
    }
    seenIds.add(id);

    const sx = clamp(s.size[0], 1, familyRule.maxDimMm);
    const sy = clamp(s.size[1], 1, familyRule.maxDimMm);
    const sz = clamp(s.size[2], 1, familyRule.maxDimMm);
    if (sx.changed || sy.changed || sz.changed) {
      issues.push({
        severity: "FIXED",
        path: `shapes.${i}.size`,
        message: `Clamped shape "${s.label}" size to valid family bounds.`,
      });
    }

    const px = clamp(s.position[0], -2000, 2000);
    const py = clamp(s.position[1], -2000, 2000);
    const pz = clamp(s.position[2], -2000, 2000);
    if (px.changed || py.changed || pz.changed) {
      issues.push({
        severity: "FIXED",
        path: `shapes.${i}.position`,
        message: `Clamped shape "${s.label}" position within workspace bounds.`,
      });
    }

    const rx = clamp(s.rotation[0], -3600, 3600).val;
    const ry = clamp(s.rotation[1], -3600, 3600).val;
    const rz = clamp(s.rotation[2], -3600, 3600).val;

    const colorToken = s.colorToken in SHAPE_COLOR_PALETTE ? s.colorToken : s.materialRole;
    if (colorToken !== s.colorToken) {
      issues.push({
        severity: "FIXED",
        path: `shapes.${i}.colorToken`,
        message: `Mapped unknown color token "${s.colorToken}" to "${colorToken}".`,
      });
    }

    const halfY = sy.val / 2;
    minBottomY = Math.min(minBottomY, py.val - halfY);

    fixedShapes.push({
      ...s,
      id,
      size: [sx.val, sy.val, sz.val],
      position: [px.val, py.val, pz.val],
      rotation: [rx, ry, rz],
      colorToken,
    });
  }

  // Ground grounded families (cars, boats, robots, etc.) so wheels/base sit flush on y = 0
  if (familyRule.grounded && fixedShapes.length > 0 && Number.isFinite(minBottomY) && Math.abs(minBottomY) > 1.5) {
    const shiftY = -minBottomY;
    for (const s of fixedShapes) {
      s.position = [s.position[0], Number((s.position[1] + shiftY).toFixed(2)), s.position[2]];
    }
    issues.push({
      severity: "FIXED",
      path: "shapes",
      message: `Shifted assembly by ${shiftY.toFixed(1)} mm vertically so base/wheels touch the ground plane.`,
    });
  }

  // Symmetry note for symmetric families
  if (familyRule.symmetricX && fixedShapes.length > 0) {
    const asymmetricOffCenter = fixedShapes.filter(
      (s) => Math.abs(s.position[2]) > 8 && !s.mirrorX && !s.array
    );
    if (asymmetricOffCenter.length > 0) {
      issues.push({
        severity: "NOTE",
        path: "shapes",
        message: `${asymmetricOffCenter.length} off-center shape(s) lack mirrorX/array flag.`,
      });
    }
  }

  return { shapes: fixedShapes, issues };
}

/**
 * Deterministic cache key including user idea text + options + spec version.
 */
export function buildStudioCacheKey(input: {
  idea: string;
  specVersion?: number;
  variantHint?: string;
  simplified?: boolean;
}): string {
  const normIdea = input.idea.trim().toLowerCase().replace(/\s+/g, " ");
  const raw = JSON.stringify({
    idea: normIdea,
    specVersion: input.specVersion ?? 2,
    variantHint: input.variantHint ?? "",
    simplified: Boolean(input.simplified),
  });
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 24);
}

/**
 * Geometry fingerprint (hash of parts + shapes + bounding box + projected edge count)
 * used by Phase 0 diagnosis and Phase 7 diversity gauntlet.
 */
export function computeSpecFingerprint(spec: {
  parts: Array<{ libraryKey: string; size: [number, number, number]; position: [number, number, number] }>;
  shapes?: Array<{ kind: string; colorToken?: string; size: [number, number, number]; position: [number, number, number]; mirrorX?: boolean }>;
}, edgeCount: number): string {
  const payload = {
    p: spec.parts.map((x) => `${x.libraryKey}:${x.size.map((n) => Math.round(n)).join("x")}@${x.position.map((n) => Math.round(n)).join(",")}`),
    s: (spec.shapes ?? []).map((x) => `${x.kind}:${x.colorToken ?? ""}:${x.size.map((n) => Math.round(n)).join("x")}@${x.position.map((n) => Math.round(n)).join(",")}${x.mirrorX ? "M" : ""}`),
    e: edgeCount,
  };
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 12);
}
