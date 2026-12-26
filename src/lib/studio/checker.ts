import type { DesignSpec } from "./spec-schema";

export interface CheckerPartSnapshot {
  id: string;
  libraryKey: string;
  position: [number, number, number];
  size: [number, number, number];
}

export interface CheckerSceneSnapshot {
  exceptions: string[];
  timedOut: boolean;
  buildDurationMs: number;
  framesRendered: number;
  meshCount: number;
  triangleCount: number;
  drawCalls: number;
  frameTimeMs: number | null;
  parts: CheckerPartSnapshot[];
  labelCount: number;
  expectedLabelCount: number;
  screenshots?: {
    front: string;
    top: string;
    iso: string;
  };
}

export interface CheckerCheckItem {
  id:
    | "no_exceptions"
    | "build_timeout_and_frames"
    | "spec_part_coverage"
    | "finite_and_tolerance"
    | "label_count"
    | "perf_limits"
    | "screenshots";
  passed: boolean;
  detail: string;
}

export interface CheckerReport {
  ok: boolean;
  checks: CheckerCheckItem[];
  missingPartIds: string[];
  extraPartIds: string[];
  sizeMismatchPartIds: string[];
  nonFinitePartIds: string[];
  buildDurationMs: number;
  triangleCount: number;
  drawCalls: number;
  frameTimeMs: number | null;
  screenshots: { front: string; top: string; iso: string } | null;
}

export function evaluateCheckerReport(
  spec: DesignSpec,
  snapshot: CheckerSceneSnapshot,
  opts: {
    buildTimeoutMs?: number;
    sizeToleranceRatio?: number;
    maxTriangles?: number;
    maxDrawCalls?: number;
  } = {}
): CheckerReport {
  const timeoutMs = opts.buildTimeoutMs ?? 8000;
  const tol = opts.sizeToleranceRatio ?? 0.1;
  const maxTriangles = opts.maxTriangles ?? 150000;
  const maxDrawCalls = opts.maxDrawCalls ?? 300;

  const specById = new Map(spec.parts.map((p) => [p.id, p]));
  const seenIds = new Set(snapshot.parts.map((p) => p.id));

  const missingPartIds = spec.parts.filter((p) => !seenIds.has(p.id)).map((p) => p.id);
  const extraPartIds = snapshot.parts.filter((p) => !specById.has(p.id)).map((p) => p.id);
  const nonFinitePartIds: string[] = [];
  const sizeMismatchPartIds: string[] = [];

  for (const actual of snapshot.parts) {
    const finite =
      actual.position.every((n) => Number.isFinite(n)) &&
      actual.size.every((n) => Number.isFinite(n));
    if (!finite) {
      nonFinitePartIds.push(actual.id);
      continue;
    }
    const expected = specById.get(actual.id);
    if (!expected) continue;

    let mismatch = false;
    for (let i = 0; i < 3; i++) {
      const expSize = expected.size[i]!;
      const actSize = actual.size[i]!;
      const allowedDelta = Math.max(2, expSize * tol);
      if (Math.abs(actSize - expSize) > allowedDelta) mismatch = true;

      const expPos = expected.position[i]!;
      const actPos = actual.position[i]!;
      const posTol = Math.max(5, expSize * tol);
      if (Math.abs(actPos - expPos) > posTol) mismatch = true;
    }
    if (mismatch) sizeMismatchPartIds.push(actual.id);
  }

  const c1: CheckerCheckItem = {
    id: "no_exceptions",
    passed: snapshot.exceptions.length === 0,
    detail:
      snapshot.exceptions.length === 0
        ? "No runtime exceptions or console errors."
        : `Exceptions: ${snapshot.exceptions.slice(0, 3).join("; ")}`,
  };

  const c2: CheckerCheckItem = {
    id: "build_timeout_and_frames",
    passed:
      !snapshot.timedOut &&
      snapshot.buildDurationMs <= timeoutMs &&
      snapshot.framesRendered > 0,
    detail: snapshot.timedOut
      ? `Build timed out (> ${timeoutMs} ms).`
      : snapshot.framesRendered <= 0
        ? "Render loop produced 0 frames."
        : `Built in ${snapshot.buildDurationMs} ms, ${snapshot.framesRendered} frame(s) rendered.`,
  };

  const c3: CheckerCheckItem = {
    id: "spec_part_coverage",
    passed:
      snapshot.meshCount > 0 &&
      missingPartIds.length === 0 &&
      extraPartIds.length === 0,
    detail:
      snapshot.meshCount === 0
        ? "Scene has no meshes."
        : missingPartIds.length > 0 || extraPartIds.length > 0
          ? `Missing: [${missingPartIds.join(", ")}], Extra: [${extraPartIds.join(", ")}]`
          : `All ${spec.parts.length} spec parts present with no extras.`,
  };

  const c4: CheckerCheckItem = {
    id: "finite_and_tolerance",
    passed: nonFinitePartIds.length === 0 && sizeMismatchPartIds.length === 0,
    detail:
      nonFinitePartIds.length > 0
        ? `Non-finite values in: [${nonFinitePartIds.join(", ")}]`
        : sizeMismatchPartIds.length > 0
          ? `Out of ${Math.round(tol * 100)}% tolerance: [${sizeMismatchPartIds.join(", ")}]`
          : `All part sizes & positions finite and within ${Math.round(tol * 100)}% tolerance.`,
  };

  const c5: CheckerCheckItem = {
    id: "label_count",
    passed: snapshot.labelCount === snapshot.expectedLabelCount,
    detail: `${snapshot.labelCount} label(s) created (expected ${snapshot.expectedLabelCount}).`,
  };

  const c6: CheckerCheckItem = {
    id: "perf_limits",
    passed: snapshot.triangleCount <= maxTriangles && snapshot.drawCalls <= maxDrawCalls,
    detail: `${snapshot.triangleCount} triangles (max ${maxTriangles}), ${snapshot.drawCalls} draw calls (max ${maxDrawCalls}).`,
  };

  const hasScreenshots = Boolean(
    snapshot.screenshots?.front && snapshot.screenshots?.top && snapshot.screenshots?.iso
  );
  const c7: CheckerCheckItem = {
    id: "screenshots",
    passed: hasScreenshots,
    detail: hasScreenshots
      ? "Captured front, top, and isometric screenshots."
      : "Missing one or more required screenshots.",
  };

  const checks = [c1, c2, c3, c4, c5, c6, c7];
  const ok = checks.every((c) => c.passed);

  return {
    ok,
    checks,
    missingPartIds,
    extraPartIds,
    sizeMismatchPartIds,
    nonFinitePartIds,
    buildDurationMs: snapshot.buildDurationMs,
    triangleCount: snapshot.triangleCount,
    drawCalls: snapshot.drawCalls,
    frameTimeMs: snapshot.frameTimeMs,
    screenshots: hasScreenshots ? snapshot.screenshots! : null,
  };
}

/**
 * Generates deterministic, valid `iyu` scene code directly from a validated DesignSpec.
 * Used as the baseline reference and for deterministic Checker tests.
 */
export function generateDeterministicIyuCode(spec: DesignSpec): string {
  const lines: string[] = [];
  const genericSet = new Set(["box", "cylinder", "sphere", "plate", "tube"]);

  for (const part of spec.parts) {
    const opts = JSON.stringify({
      id: part.id,
      position: part.position,
      rotation: part.rotation,
      size: part.size,
      label: part.label,
    });
    if (genericSet.has(part.libraryKey)) {
      lines.push(`iyu.${part.libraryKey}(${opts});`);
    } else {
      lines.push(`iyu.part(${JSON.stringify(part.libraryKey)}, ${opts});`);
    }
    lines.push(`iyu.label(${JSON.stringify(part.id)}, ${JSON.stringify(part.label)});`);
  }

  for (const anim of spec.animations) {
    lines.push(
      `iyu.animate(${JSON.stringify(anim.id)}, ${JSON.stringify({
        targets: anim.targets,
        kind: anim.kind,
        axis: anim.axis,
        speed: anim.speed,
      })});`
    );
  }

  return lines.join("\n");
}
