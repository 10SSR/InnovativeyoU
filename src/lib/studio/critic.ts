import type { DesignBrief } from "./brief";
import type { DesignSpec } from "./spec-schema";
import { validateAndFixShapes } from "./spec-v2";
import { buildExtraShapes, isExtraAllowedForFamily } from "./variants/extras";
import type { ExtraKind } from "./variants/types";

export interface CriticIssue {
  severity: "fail" | "warn" | "pass";
  code: string;
  message: string;
  suggestedExtra?: ExtraKind;
}

export interface CriticResult {
  ok: boolean;
  issues: CriticIssue[];
  patchedSpec: DesignSpec;
  patchesApplied: string[];
}

export interface CriticPatchOp {
  op: "add_extra" | "resize_overall";
  extra?: ExtraKind;
  scale?: number;
  reason: string;
}

function getAllLabelsText(spec: DesignSpec): string {
  const partText = spec.parts.map((p) => `${p.label} ${p.libraryKey} ${p.notes}`).join(" ");
  const shapeText = (spec.shapes ?? []).map((s) => `${s.label} ${s.group} ${s.kind}`).join(" ");
  return `${spec.title} ${spec.summary} ${partText} ${shapeText}`.toLowerCase();
}

/**
 * Deterministic Critic: compares the finished DesignSpec against the DesignBrief
 * (must_have_features, count_hints, symmetry) and auto-patches safe missing extras
 * (capped at 2 loops). AI Critic patches can never override a deterministic fail.
 */
export function runDeterministicCritic(
  spec: DesignSpec,
  brief: DesignBrief,
  opts: { maxLoops?: number } = {}
): CriticResult {
  const maxLoops = opts.maxLoops ?? 2;
  let current: DesignSpec = {
    ...spec,
    shapes: spec.shapes ? [...spec.shapes] : undefined,
    assumptions: [...spec.assumptions],
  };
  const patchesApplied: string[] = [];
  let issues: CriticIssue[] = [];

  for (let loop = 0; loop < maxLoops; loop++) {
    issues = [];
    const corpus = getAllLabelsText(current);
    const pendingExtras: ExtraKind[] = [];

    // 1. Must-have feature coverage
    for (const feat of brief.must_have_features) {
      const words = feat.toLowerCase().split(/\s+/).filter((w) => w.length >= 3);
      const present = words.length === 0 || words.some((w) => corpus.includes(w));
      if (present) {
        issues.push({ severity: "pass", code: `feature_ok:${feat}`, message: `Feature "${feat}" present.` });
      } else {
        let extra: ExtraKind | undefined;
        if (/fin/.test(feat)) extra = "fin";
        else if (/spoiler|wing/.test(feat)) extra = "spoiler";
        else if (/scoop/.test(feat)) extra = "scoop";
        else if (/vent|blade/.test(feat)) extra = "vent";
        else if (/canopy/.test(feat)) extra = "canopy";
        else if (/light/.test(feat)) extra = "light_bar";
        else if (/bumper/.test(feat)) extra = "bumper";

        issues.push({
          severity: "warn",
          code: `feature_missing:${feat}`,
          message: `Requested feature "${feat}" was not explicitly found.`,
          suggestedExtra: extra,
        });
        if (
          extra &&
          isExtraAllowedForFamily(extra, current.family ?? brief.family, current.variant) &&
          !pendingExtras.includes(extra)
        ) {
          pendingExtras.push(extra);
        }
      }
    }

    // 2. Count hints verification
    if (brief.count_hints.rotors && brief.family === "drone") {
      const motors = current.parts.filter((p) => p.libraryKey === "motor_brushless").length;
      const props = current.parts.filter((p) => p.libraryKey === "propeller").length;
      const expected = brief.count_hints.rotors;
      const ok = motors >= expected && props >= expected;
      issues.push({
        severity: ok ? "pass" : "fail",
        code: "count_rotors",
        message: ok
          ? `Rotor count matches (${motors} motors, ${props} props for ${expected}).`
          : `Expected ${expected} rotors, found ${motors} motors and ${props} props.`,
      });
    }

    if (brief.count_hints.fingers && brief.family === "hand") {
      const fingerGroups = new Set(
        (current.shapes ?? [])
          .filter((s) => /^finger_\d+/.test(s.group))
          .map((s) => s.group)
      );
      const ok = fingerGroups.size >= brief.count_hints.fingers;
      issues.push({
        severity: ok ? "pass" : "fail",
        code: "count_fingers",
        message: ok
          ? `Finger count matches (${fingerGroups.size} articulated finger groups).`
          : `Expected ${brief.count_hints.fingers} fingers, found ${fingerGroups.size}.`,
      });
    }

    if (brief.count_hints.wheels && (brief.family === "car" || brief.family === "tank_rover")) {
      const wheels = current.parts.filter((p) => p.libraryKey === "wheel").length;
      const ok = wheels >= brief.count_hints.wheels;
      issues.push({
        severity: ok ? "pass" : "fail",
        code: "count_wheels",
        message: ok
          ? `Wheel count matches (${wheels} wheels).`
          : `Expected ${brief.count_hints.wheels} wheels, found ${wheels}.`,
      });
    }

    // Stop if no auto-patchable extras remain
    if (pendingExtras.length === 0) break;

    const addedShapes = pendingExtras.flatMap((ex) =>
      buildExtraShapes(ex, {
        idPrefix: `critic_${loop}_${ex}`,
        lengthMm: 240,
        widthMm: 112,
        topY: 56,
      })
    );
    const fixed = validateAndFixShapes([...(current.shapes ?? []), ...addedShapes], {
      family: brief.family,
    });
    current = {
      ...current,
      shapes: fixed.shapes,
    };
    patchesApplied.push(...pendingExtras.map((e) => `Added extra: ${e}`));
  }

  const hasFail = issues.some((i) => i.severity === "fail");
  return {
    ok: !hasFail,
    issues,
    patchedSpec: current,
    patchesApplied,
  };
}

/**
 * Applies structured AI Critic patch operations safely without ever overriding deterministic fails.
 */
export function applyCriticPatches(
  spec: DesignSpec,
  family: string,
  ops: CriticPatchOp[]
): { spec: DesignSpec; applied: string[] } {
  const applied: string[] = [];
  let shapes = [...(spec.shapes ?? [])];

  for (const op of ops.slice(0, 6)) {
    if (op.op === "add_extra" && op.extra) {
      if (!isExtraAllowedForFamily(op.extra, family, spec.variant)) continue;
      shapes.push(...buildExtraShapes(op.extra, { idPrefix: `ai_ex_${op.extra}` }));
      applied.push(`AI Critic added ${op.extra}: ${op.reason}`);
    } else if (op.op === "resize_overall" && typeof op.scale === "number" && op.scale >= 0.6 && op.scale <= 1.6) {
      shapes = shapes.map((s) => ({
        ...s,
        size: [s.size[0] * op.scale!, s.size[1] * op.scale!, s.size[2] * op.scale!],
        position: [s.position[0] * op.scale!, s.position[1] * op.scale!, s.position[2] * op.scale!],
      }));
      applied.push(`AI Critic scaled body by ×${op.scale.toFixed(2)}: ${op.reason}`);
    }
  }

  const fixed = validateAndFixShapes(shapes, { family });
  return {
    spec: { ...spec, shapes: fixed.shapes },
    applied,
  };
}
