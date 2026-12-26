import { z } from "zod";

export const GENERIC_PRIMITIVE_KEYS = ["box", "cylinder", "sphere", "plate", "tube"] as const;
export type GenericPrimitiveKey = (typeof GENERIC_PRIMITIVE_KEYS)[number];

export const PART_ROLES = [
  "controller",
  "sensor",
  "actuator",
  "driver",
  "power",
  "structure",
  "fastener",
  "wiring",
  "prototype",
  "other",
] as const;

export const CONNECTION_TYPES = ["screw", "glue", "wire", "snap", "slot"] as const;

export const ANIMATION_KINDS = ["rotate", "oscillate", "bob", "slide"] as const;
export const AXES = ["x", "y", "z"] as const;

const finiteNumber = z
  .number()
  .finite({ message: "Must be a finite number" });

const sizeComponent = finiteNumber
  .min(1, { message: "Size must be at least 1 mm" })
  .max(2000, { message: "Size must be at most 2000 mm" });

const positionComponent = finiteNumber
  .min(-5000, { message: "Position out of range (-5000 to 5000 mm)" })
  .max(5000, { message: "Position out of range (-5000 to 5000 mm)" });

const rotationComponent = finiteNumber
  .min(-3600, { message: "Rotation out of range" })
  .max(3600, { message: "Rotation out of range" });

export const specPartSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-zA-Z0-9_-]+$/, "Part id must use letters, numbers, _ or -"),
  libraryKey: z.string().trim().min(1).max(60),
  sku: z.string().trim().min(1).max(60).nullable().default(null),
  label: z.string().trim().min(1).max(80),
  role: z.string().trim().min(1).max(40).default("other"),
  generic: z.boolean().optional(),
  size: z.tuple([sizeComponent, sizeComponent, sizeComponent]),
  position: z.tuple([positionComponent, positionComponent, positionComponent]),
  rotation: z.tuple([rotationComponent, rotationComponent, rotationComponent]).default([0, 0, 0]),
  notes: z.string().max(300).default(""),
});

export const specConnectionSchema = z.object({
  from: z.string().trim().min(1),
  to: z.string().trim().min(1),
  type: z.enum(CONNECTION_TYPES).default("wire"),
  note: z.string().max(200).default(""),
});

export const specAnimationSchema = z.object({
  id: z
    .string()
    .trim()
    .min(1)
    .max(40)
    .regex(/^[a-zA-Z0-9_-]+$/, "Animation id must use letters, numbers, _ or -"),
  label: z.string().trim().min(1).max(80),
  targets: z.array(z.string().trim().min(1)).min(1).max(30),
  kind: z.enum(ANIMATION_KINDS).default("rotate"),
  axis: z.enum(AXES).default("x"),
  speed: finiteNumber.min(0.05).max(10).default(1.0),
});

export const designSpecSchema = z
  .object({
    specVersion: z.literal(1),
    title: z.string().trim().min(2).max(120),
    summary: z.string().trim().min(2).max(600),
    units: z.literal("mm"),
    assumptions: z.array(z.string().trim().min(1).max(240)).max(20).default([]),
    openQuestions: z.array(z.string().trim().min(1).max(240)).max(10).default([]),
    parts: z.array(specPartSchema).min(1, "Spec must include at least 1 part").max(60, "Spec can include at most 60 parts"),
    connections: z.array(specConnectionSchema).max(120).default([]),
    animations: z.array(specAnimationSchema).max(20).default([]),
  })
  .superRefine((spec, ctx) => {
    const ids = new Set<string>();
    for (let i = 0; i < spec.parts.length; i++) {
      const part = spec.parts[i]!;
      if (ids.has(part.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["parts", i, "id"],
          message: `Duplicate part id "${part.id}"`,
        });
      }
      ids.add(part.id);
    }

    for (let i = 0; i < spec.connections.length; i++) {
      const conn = spec.connections[i]!;
      if (!ids.has(conn.from)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["connections", i, "from"],
          message: `Connection references unknown part id "${conn.from}"`,
        });
      }
      if (!ids.has(conn.to)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["connections", i, "to"],
          message: `Connection references unknown part id "${conn.to}"`,
        });
      }
    }

    const animIds = new Set<string>();
    for (let i = 0; i < spec.animations.length; i++) {
      const anim = spec.animations[i]!;
      if (animIds.has(anim.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["animations", i, "id"],
          message: `Duplicate animation id "${anim.id}"`,
        });
      }
      animIds.add(anim.id);
      for (let j = 0; j < anim.targets.length; j++) {
        const target = anim.targets[j]!;
        if (!ids.has(target)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["animations", i, "targets", j],
            message: `Animation references unknown part id "${target}"`,
          });
        }
      }
    }
  });

export type SpecPart = z.infer<typeof specPartSchema>;
export type SpecConnection = z.infer<typeof specConnectionSchema>;
export type SpecAnimation = z.infer<typeof specAnimationSchema>;
export type DesignSpec = z.infer<typeof designSpecSchema>;

export interface ValidationIssue {
  path: string;
  message: string;
}

export function validateDesignSpec(
  raw: unknown,
  knownLibraryKeys?: Set<string>
): { ok: true; spec: DesignSpec } | { ok: false; errors: ValidationIssue[] } {
  const parsed = designSpecSchema.safeParse(raw);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.map((issue) => ({
        path: issue.path.join(".") || "root",
        message: issue.message,
      })),
    };
  }

  const genericSet = new Set<string>(GENERIC_PRIMITIVE_KEYS);
  const normalizedParts = parsed.data.parts.map((part) => {
    const isGenericPrimitive = genericSet.has(part.libraryKey);
    const isUnknownKey = knownLibraryKeys ? !knownLibraryKeys.has(part.libraryKey) : false;
    return {
      ...part,
      // SKUs are strictly populated server-side from catalogue lookup; never trust AI-provided SKUs.
      sku: part.sku ?? null,
      generic: isGenericPrimitive || isUnknownKey || part.generic === true ? true : undefined,
    };
  });

  if (knownLibraryKeys) {
    const errors: ValidationIssue[] = [];
    for (let i = 0; i < normalizedParts.length; i++) {
      const p = normalizedParts[i]!;
      if (!knownLibraryKeys.has(p.libraryKey) && !genericSet.has(p.libraryKey)) {
        errors.push({
          path: `parts.${i}.libraryKey`,
          message: `Unknown libraryKey "${p.libraryKey}". Use a known part key or generic primitive (${GENERIC_PRIMITIVE_KEYS.join(", ")}).`,
        });
      }
    }
    if (errors.length > 0) {
      return { ok: false, errors };
    }
  }

  return {
    ok: true,
    spec: {
      ...parsed.data,
      parts: normalizedParts,
    },
  };
}

export interface SpecDiffSummary {
  added: string[];
  removed: string[];
  moved: string[];
  resized: string[];
  updated: string[];
  summaryLines: string[];
}

function tuplesDiffer(a: [number, number, number], b: [number, number, number], eps = 0.05): boolean {
  return Math.abs(a[0] - b[0]) > eps || Math.abs(a[1] - b[1]) > eps || Math.abs(a[2] - b[2]) > eps;
}

export function diffDesignSpecs(prev: DesignSpec, next: DesignSpec): SpecDiffSummary {
  const prevById = new Map(prev.parts.map((p) => [p.id, p]));
  const nextById = new Map(next.parts.map((p) => [p.id, p]));

  const added: string[] = [];
  const removed: string[] = [];
  const moved: string[] = [];
  const resized: string[] = [];
  const updated: string[] = [];
  const summaryLines: string[] = [];

  for (const part of next.parts) {
    const old = prevById.get(part.id);
    if (!old) {
      added.push(part.label);
      summaryLines.push(`Added ${part.label} (${part.id})`);
      continue;
    }
    if (tuplesDiffer(old.size, part.size)) {
      resized.push(part.label);
      summaryLines.push(
        `Resized ${part.label} (${Math.round(old.size[0])}×${Math.round(old.size[1])}×${Math.round(old.size[2])} → ${Math.round(part.size[0])}×${Math.round(part.size[1])}×${Math.round(part.size[2])} mm)`
      );
    }
    if (tuplesDiffer(old.position, part.position)) {
      moved.push(part.label);
      summaryLines.push(`Moved ${part.label}`);
    }
    if (old.label !== part.label || old.libraryKey !== part.libraryKey || tuplesDiffer(old.rotation, part.rotation)) {
      updated.push(part.label);
      summaryLines.push(`Updated ${part.label}`);
    }
  }

  for (const old of prev.parts) {
    if (!nextById.has(old.id)) {
      removed.push(old.label);
      summaryLines.push(`Removed ${old.label} (${old.id})`);
    }
  }

  if (summaryLines.length === 0) {
    if (prev.title !== next.title || prev.summary !== next.summary) {
      summaryLines.push("Updated project title or summary");
    } else {
      summaryLines.push("No geometry changes detected");
    }
  }

  return { added, removed, moved, resized, updated, summaryLines };
}

export function getSpecBounds(spec: DesignSpec): {
  min: [number, number, number];
  max: [number, number, number];
  size: [number, number, number];
  center: [number, number, number];
} {
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (const part of spec.parts) {
    const [cx, cy, cz] = part.position;
    const [sx, sy, sz] = part.size;
    minX = Math.min(minX, cx - sx / 2);
    maxX = Math.max(maxX, cx + sx / 2);
    minY = Math.min(minY, cy - sy / 2);
    maxY = Math.max(maxY, cy + sy / 2);
    minZ = Math.min(minZ, cz - sz / 2);
    maxZ = Math.max(maxZ, cz + sz / 2);
  }

  if (!Number.isFinite(minX)) {
    return {
      min: [0, 0, 0],
      max: [100, 50, 100],
      size: [100, 50, 100],
      center: [50, 25, 50],
    };
  }

  return {
    min: [minX, minY, minZ],
    max: [maxX, maxY, maxZ],
    size: [Math.max(1, maxX - minX), Math.max(1, maxY - minY), Math.max(1, maxZ - minZ)],
    center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2],
  };
}
