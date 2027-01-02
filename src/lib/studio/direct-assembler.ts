import * as THREE from "three";
import { buildPartObject3D } from "./parts/factories-3d";
import { buildFreeformShapeInstances } from "./shape-builder";
import { upgradePartMaterialsForStudio } from "./studio-render-utils";
import type { DesignSpec, SpecAnimation, SpecPart } from "./spec-schema";

export type DisplayMode =
  | "shaded"
  | "shaded-edges"
  | "wireframe"
  | "hidden-line"
  | "x-ray";

export interface DirectSceneCheckItem {
  id:
    | "not_empty"
    | "all_parts_present"
    | "finite_transforms"
    | "size_tolerance"
    | "labels_match"
    | "budgets";
  passed: boolean;
  detail: string;
}

export interface DirectSceneCheckReport {
  ok: boolean;
  status: "ready" | "empty" | "failed";
  checks: DirectSceneCheckItem[];
  meshCount: number;
  triangleCount: number;
  drawCalls: number;
  missingPartIds: string[];
  nonFinitePartIds: string[];
  sizeMismatchPartIds: string[];
  fallbackPartIds: string[];
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
    center: [number, number, number];
  };
}

export interface DirectBuiltScene {
  rootGroup: THREE.Group;
  partObjects: Map<string, THREE.Object3D>;
  edgeGroups: THREE.LineSegments[];
  basePositions: Map<string, THREE.Vector3>;
  baseRotations: Map<string, THREE.Euler>;
  labels: Array<{ partId: string; text: string }>;
  animations: SpecAnimation[];
  meshCount: number;
  triangleCount: number;
  drawCalls: number;
  fallbackPartIds: string[];
  fallbackReasons: Record<string, string>;
  boundingBox: THREE.Box3;
  report: DirectSceneCheckReport;
}

export interface DirectAssemblyOptions {
  /** Custom factory override (used by failure-injection tests). */
  factoryOverride?: (libraryKey: string, opts: { size: [number, number, number]; id?: string }) => THREE.Group;
  /** Size tolerance ratio (default 0.10 = 10%). */
  sizeToleranceRatio?: number;
  /** Max triangles budget (default 200,000). */
  maxTriangles?: number;
  /** Max draw calls budget (default 600). */
  maxDrawCalls?: number;
  /** Include crisp CAD crease edges (default true). */
  includeEdges?: boolean;
  /** Crease edge angle threshold in degrees (default 28). */
  edgeAngleDeg?: number;
  /** Hidden part IDs to skip visibility. */
  hiddenPartIds?: Set<string>;
}

function makeFallbackBox(size: [number, number, number]): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.55,
    metalness: 0.15,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size[0], size[1], size[2]), mat);
  g.add(mesh);
  return g;
}

function countGeometryTriangles(geo: THREE.BufferGeometry): number {
  if (geo.index) return geo.index.count / 3;
  const pos = geo.getAttribute("position");
  return pos ? pos.count / 3 : 0;
}

function isBoxFinite(box: THREE.Box3): boolean {
  return (
    Number.isFinite(box.min.x) &&
    Number.isFinite(box.min.y) &&
    Number.isFinite(box.min.z) &&
    Number.isFinite(box.max.x) &&
    Number.isFinite(box.max.y) &&
    Number.isFinite(box.max.z)
  );
}

function getBoxSizeArr(box: THREE.Box3): [number, number, number] {
  const s = new THREE.Vector3();
  box.getSize(s);
  return [s.x, s.y, s.z];
}

function addCreaseEdgesToGroup(
  obj: THREE.Object3D,
  partId: string,
  angleDeg: number,
  edgeGroups: THREE.LineSegments[]
) {
  const lineMat = new THREE.LineBasicMaterial({
    color: 0x0f172a,
    transparent: true,
    opacity: 0.48,
  });
  const toAttach: Array<{ parent: THREE.Mesh; lines: THREE.LineSegments }> = [];
  obj.traverse((child) => {
    if (child instanceof THREE.Mesh && child.geometry) {
      let edgesGeo: THREE.EdgesGeometry;
      if (child.geometry.type === "RoundedBoxGeometry") {
        // RoundedBoxGeometry (segments >= 2) has < 28° bevel angles so EdgesGeometry emits 0 lines.
        // Project its clean 12-edge local box silhouette so 2D CAD drawings, DXF, and Hidden Line stay exact!
        child.geometry.computeBoundingBox();
        const bb = child.geometry.boundingBox;
        if (bb) {
          const sx = Math.max(0.01, bb.max.x - bb.min.x);
          const sy = Math.max(0.01, bb.max.y - bb.min.y);
          const sz = Math.max(0.01, bb.max.z - bb.min.z);
          const cx = (bb.min.x + bb.max.x) / 2;
          const cy = (bb.min.y + bb.max.y) / 2;
          const cz = (bb.min.z + bb.max.z) / 2;
          const boxGeo = new THREE.BoxGeometry(sx, sy, sz);
          boxGeo.translate(cx, cy, cz);
          edgesGeo = new THREE.EdgesGeometry(boxGeo, angleDeg);
          boxGeo.dispose();
        } else {
          edgesGeo = new THREE.EdgesGeometry(child.geometry, angleDeg);
        }
      } else {
        edgesGeo = new THREE.EdgesGeometry(child.geometry, angleDeg);
      }
      const lines = new THREE.LineSegments(edgesGeo, lineMat.clone());
      lines.name = `${partId}_edges`;
      lines.userData = { isCadEdge: true, partId };
      lines.raycast = () => {}; // Never block part selection raycasting
      toAttach.push({ parent: child, lines });
    }
  });
  for (const item of toAttach) {
    item.parent.add(item.lines);
    edgeGroups.push(item.lines);
  }
  lineMat.dispose();
}

/**
 * Deterministic, AI-free assembler: builds the Three.js scene directly from a DesignSpec.
 * Runs instantly in the browser with per-part fallback isolation and full scene checks.
 */
export function buildSceneFromSpec(
  spec: DesignSpec,
  opts: DirectAssemblyOptions = {}
): DirectBuiltScene {
  const factory = opts.factoryOverride ?? buildPartObject3D;
  const tol = opts.sizeToleranceRatio ?? 0.1;
  const maxTriangles = opts.maxTriangles ?? 200_000;
  const maxDrawCalls = opts.maxDrawCalls ?? 600;
  const includeEdges = opts.includeEdges ?? true;
  const edgeAngleDeg = opts.edgeAngleDeg ?? 28;

  const rootGroup = new THREE.Group();
  rootGroup.name = "studio-assembly-root";
  const partObjects = new Map<string, THREE.Object3D>();
  const edgeGroups: THREE.LineSegments[] = [];
  const basePositions = new Map<string, THREE.Vector3>();
  const baseRotations = new Map<string, THREE.Euler>();
  const labels: Array<{ partId: string; text: string }> = [];
  const fallbackPartIds: string[] = [];
  const fallbackReasons: Record<string, string> = {};

  let meshCount = 0;
  let triangleCount = 0;
  let drawCalls = 0;

  const nonFinitePartIds: string[] = [];
  const sizeMismatchPartIds: string[] = [];

  for (const part of spec.parts) {
    let obj: THREE.Group;
    try {
      obj = factory(part.libraryKey, { size: part.size, id: part.id });
    } catch (err) {
      fallbackPartIds.push(part.id);
      fallbackReasons[part.id] = err instanceof Error ? err.message : "Factory threw an error";
      obj = makeFallbackBox(part.size);
    }

    // Ensure at least one mesh exists even if factory returned an empty Group
    let hasMesh = false;
    obj.traverse((c) => {
      if (c instanceof THREE.Mesh) hasMesh = true;
    });
    if (!hasMesh) {
      fallbackPartIds.push(part.id);
      fallbackReasons[part.id] = fallbackReasons[part.id] ?? "Factory returned empty geometry";
      obj = makeFallbackBox(part.size);
    }

    // Measure unrotated local bounding box against spec size
    obj.updateMatrixWorld(true);
    const localBox = new THREE.Box3().setFromObject(obj);
    if (!isBoxFinite(localBox)) {
      nonFinitePartIds.push(part.id);
    } else if (part.libraryKey === "propeller") {
      // Odd-blade propellers are hub-centered at (0,0), so measure swept rotor diameter vs [D, H, D]
      let maxR = 0;
      const vTmp = new THREE.Vector3();
      obj.traverse((c) => {
        if (!(c instanceof THREE.Mesh)) return;
        const pos = c.geometry.getAttribute("position");
        if (!pos) return;
        for (let idx = 0; idx < pos.count; idx++) {
          vTmp.fromBufferAttribute(pos, idx).applyMatrix4(c.matrixWorld);
          const rr = Math.hypot(vTmp.x, vTmp.z);
          if (rr > maxR) maxR = rr;
        }
      });
      const sweptDia = maxR * 2;
      const expDia = Math.max(part.size[0]!, part.size[2]!);
      const actualH = localBox.max.y - localBox.min.y;
      if (
        Math.abs(sweptDia - expDia) > Math.max(2.5, expDia * tol) ||
        Math.abs(actualH - part.size[1]!) > Math.max(2.5, part.size[1]! * tol)
      ) {
        sizeMismatchPartIds.push(part.id);
      }
    } else {
      const actualSize = getBoxSizeArr(localBox);
      for (let i = 0; i < 3; i++) {
        const exp = part.size[i]!;
        const act = actualSize[i]!;
        const allowed = Math.max(2.5, exp * tol);
        if (Math.abs(act - exp) > allowed) {
          sizeMismatchPartIds.push(part.id);
          break;
        }
      }
    }

    obj.name = part.id;
    obj.userData = {
      partId: part.id,
      libraryKey: part.libraryKey,
      label: part.label,
      role: part.role,
      size: part.size,
      isFallback: fallbackPartIds.includes(part.id),
    };

    const [px, py, pz] = part.position;
    const [rx, ry, rz] = part.rotation;
    if (
      !Number.isFinite(px) ||
      !Number.isFinite(py) ||
      !Number.isFinite(pz) ||
      !Number.isFinite(rx) ||
      !Number.isFinite(ry) ||
      !Number.isFinite(rz)
    ) {
      nonFinitePartIds.push(part.id);
    } else {
      obj.position.set(px, py, pz);
      obj.rotation.set(
        THREE.MathUtils.degToRad(rx),
        THREE.MathUtils.degToRad(ry),
        THREE.MathUtils.degToRad(rz)
      );
    }

    if (opts.hiddenPartIds?.has(part.id)) {
      obj.visible = false;
    }

    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        child.userData = { ...child.userData, partId: part.id };
        meshCount += 1;
        drawCalls += 1;
        triangleCount += countGeometryTriangles(child.geometry);
      }
    });

    upgradePartMaterialsForStudio(obj, {
      libraryKey: part.libraryKey,
      role: part.role,
      label: part.label,
    });

    if (includeEdges) {
      addCreaseEdgesToGroup(obj, part.id, edgeAngleDeg, edgeGroups);
    }

    rootGroup.add(obj);
    partObjects.set(part.id, obj);
    basePositions.set(part.id, obj.position.clone());
    baseRotations.set(part.id, obj.rotation.clone());
    labels.push({ partId: part.id, text: part.label });
  }

  // Phase 3: Assemble optional freeform body shapes[] layer (same single spec feeds both CAD drawing & 3D view)
  if (Array.isArray(spec.shapes) && spec.shapes.length > 0) {
    for (const shape of spec.shapes) {
      let instances;
      try {
        instances = buildFreeformShapeInstances(shape);
      } catch {
        continue;
      }
      for (const inst of instances) {
        const obj = inst.group;
        obj.name = inst.instanceId;
        obj.userData = {
          partId: inst.instanceId,
          shapeId: shape.id,
          group: shape.group,
          label: shape.label,
          materialRole: shape.materialRole,
          isFreeformShape: true,
        };
        obj.position.set(inst.position[0], inst.position[1], inst.position[2]);
        obj.rotation.set(
          THREE.MathUtils.degToRad(inst.rotation[0]),
          THREE.MathUtils.degToRad(inst.rotation[1]),
          THREE.MathUtils.degToRad(inst.rotation[2])
        );
        if (opts.hiddenPartIds?.has(shape.id) || opts.hiddenPartIds?.has(inst.instanceId)) {
          obj.visible = false;
        }
        obj.traverse((child) => {
          if (child instanceof THREE.Mesh) {
            child.castShadow = true;
            child.receiveShadow = true;
            child.userData = { ...child.userData, partId: inst.instanceId, isFreeformShape: true };
            meshCount += 1;
            drawCalls += 1;
            triangleCount += countGeometryTriangles(child.geometry);
          }
        });
        upgradePartMaterialsForStudio(obj, {
          label: shape.label,
          materialRole: shape.materialRole,
          isFreeformShape: true,
        });
        if (includeEdges) {
          addCreaseEdgesToGroup(obj, inst.instanceId, edgeAngleDeg, edgeGroups);
        }
        rootGroup.add(obj);
        partObjects.set(inst.instanceId, obj);
        basePositions.set(inst.instanceId, obj.position.clone());
        baseRotations.set(inst.instanceId, obj.rotation.clone());
      }
    }
  }

  rootGroup.updateMatrixWorld(true);
  const boundingBox = new THREE.Box3();
  if (spec.parts.length > 0 && partObjects.size > 0) {
    boundingBox.setFromObject(rootGroup);
  }
  const hasValidBounds = spec.parts.length > 0 && isBoxFinite(boundingBox);
  const minArr: [number, number, number] = hasValidBounds
    ? [boundingBox.min.x, boundingBox.min.y, boundingBox.min.z]
    : [0, 0, 0];
  const maxArr: [number, number, number] = hasValidBounds
    ? [boundingBox.max.x, boundingBox.max.y, boundingBox.max.z]
    : [100, 50, 100];
  const sizeArr: [number, number, number] = [
    Math.max(1, maxArr[0] - minArr[0]),
    Math.max(1, maxArr[1] - minArr[1]),
    Math.max(1, maxArr[2] - minArr[2]),
  ];
  const centerArr: [number, number, number] = [
    (minArr[0] + maxArr[0]) / 2,
    (minArr[1] + maxArr[1]) / 2,
    (minArr[2] + maxArr[2]) / 2,
  ];

  const missingPartIds = spec.parts
    .map((p: SpecPart) => p.id)
    .filter((id) => !partObjects.has(id));

  const roundedTris = Math.round(triangleCount);

  const checks: DirectSceneCheckItem[] = [
    {
      id: "not_empty",
      passed: spec.parts.length > 0 && meshCount > 0,
      detail:
        spec.parts.length === 0
          ? "This design has no parts yet."
          : meshCount === 0
            ? "Assembly produced 0 meshes."
            : `${meshCount} mesh(es) assembled across ${spec.parts.length} part(s).`,
    },
    {
      id: "all_parts_present",
      passed: missingPartIds.length === 0,
      detail:
        missingPartIds.length === 0
          ? `All ${spec.parts.length} spec parts present.`
          : `Missing part(s): ${missingPartIds.join(", ")}`,
    },
    {
      id: "finite_transforms",
      passed: nonFinitePartIds.length === 0 && (spec.parts.length === 0 || hasValidBounds),
      detail:
        nonFinitePartIds.length === 0
          ? "All transforms and bounds are finite."
          : `Non-finite transform in: ${Array.from(new Set(nonFinitePartIds)).join(", ")}`,
    },
    {
      id: "size_tolerance",
      passed: sizeMismatchPartIds.length === 0,
      detail:
        sizeMismatchPartIds.length === 0
          ? `All part sizes match spec within ±${Math.round(tol * 100)}%.`
          : `Size mismatch beyond ±${Math.round(tol * 100)}%: ${sizeMismatchPartIds.join(", ")}`,
    },
    {
      id: "labels_match",
      passed: labels.length === spec.parts.length,
      detail: `${labels.length} label(s) for ${spec.parts.length} part(s).`,
    },
    {
      id: "budgets",
      passed: roundedTris <= maxTriangles && drawCalls <= maxDrawCalls,
      detail: `${roundedTris} triangles (max ${maxTriangles}), ${drawCalls} draw calls (max ${maxDrawCalls}).`,
    },
  ];

  const isEmpty = spec.parts.length === 0 || meshCount === 0;
  const allOk = checks.every((c) => c.passed);
  const status: DirectSceneCheckReport["status"] = isEmpty
    ? "empty"
    : allOk || (missingPartIds.length === 0 && nonFinitePartIds.length === 0)
      ? allOk
        ? "ready"
        : "failed"
      : "failed";

  return {
    rootGroup,
    partObjects,
    edgeGroups,
    basePositions,
    baseRotations,
    labels,
    animations: spec.animations,
    meshCount,
    triangleCount: roundedTris,
    drawCalls,
    fallbackPartIds: Array.from(new Set(fallbackPartIds)),
    fallbackReasons,
    boundingBox,
    report: {
      ok: allOk,
      status,
      checks,
      meshCount,
      triangleCount: roundedTris,
      drawCalls,
      missingPartIds,
      nonFinitePartIds: Array.from(new Set(nonFinitePartIds)),
      sizeMismatchPartIds: Array.from(new Set(sizeMismatchPartIds)),
      fallbackPartIds: Array.from(new Set(fallbackPartIds)),
      bounds: {
        min: minArr,
        max: maxArr,
        size: sizeArr,
        center: centerArr,
      },
    },
  };
}

/**
 * Computes exact auto-frame camera distance from a bounding box's bounding sphere and FOV.
 */
export function computeAutoFrameCamera(
  bounds: { min: [number, number, number]; max: [number, number, number]; center: [number, number, number]; size: [number, number, number] },
  fovDeg = 42,
  aspect = 1.44,
  direction: [number, number, number] = [0.75, 0.52, 0.82],
  padding = 1.28
): { position: [number, number, number]; target: [number, number, number]; distance: number } {
  const radius = Math.max(20, Math.hypot(bounds.size[0], bounds.size[1], bounds.size[2]) / 2);
  const vFov = THREE.MathUtils.degToRad(fovDeg);
  const hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(0.5, aspect));
  const minFov = Math.min(vFov, hFov);
  const distance = (radius / Math.sin(minFov / 2)) * padding;

  const dirVec = new THREE.Vector3(direction[0], direction[1], direction[2]).normalize();
  const center = new THREE.Vector3(bounds.center[0], bounds.center[1], bounds.center[2]);
  const camPos = center.clone().addScaledVector(dirVec, distance);

  return {
    position: [camPos.x, camPos.y, camPos.z],
    target: [center.x, center.y, center.z],
    distance,
  };
}

/**
 * Applies a CAD display mode to every mesh and crease-edge line in the assembly.
 */
export function applyDisplayMode(
  built: DirectBuiltScene,
  mode: DisplayMode
): void {
  const showEdges = mode === "shaded-edges" || mode === "hidden-line";

  for (const line of built.edgeGroups) {
    line.visible = showEdges;
    const mat = line.material as THREE.LineBasicMaterial;
    if (mode === "hidden-line") {
      mat.color.setHex(0x0f172a);
      mat.opacity = 0.85;
    } else {
      mat.color.setHex(0x1e293b);
      mat.opacity = 0.26;
    }
  }

  built.rootGroup.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.userData?.isCadEdge) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    for (const m of mats) {
      if (!(m instanceof THREE.MeshStandardMaterial || m instanceof THREE.MeshPhysicalMaterial || m instanceof THREE.MeshBasicMaterial)) {
        continue;
      }
      if (!child.userData._origMatSaved && "color" in m) {
        child.userData._origMatSaved = true;
        child.userData._origColor = (m.color as THREE.Color).getHex();
        child.userData._origMatColorWithMap = (m.color as THREE.Color).getHex();
        child.userData._origMap = "map" in m ? m.map : null;
        child.userData._origOpacity = m.opacity;
        child.userData._origTransparent = m.transparent;
      }
      const origColor = typeof child.userData._origColor === "number" ? child.userData._origColor : 0x64748b;
      const origMapColor =
        typeof child.userData._origMatColorWithMap === "number"
          ? child.userData._origMatColorWithMap
          : origColor;
      const origMap = (child.userData._origMap as THREE.Texture | null | undefined) ?? null;

      if (mode === "wireframe") {
        m.wireframe = true;
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
        if ("map" in m) m.map = null;
        if ("color" in m) (m.color as THREE.Color).setHex(origColor);
      } else if (mode === "x-ray") {
        m.wireframe = false;
        m.transparent = true;
        m.opacity = 0.28;
        m.depthWrite = false;
        if ("map" in m) m.map = origMap;
        if ("color" in m) (m.color as THREE.Color).setHex(origMap ? origMapColor : origColor);
      } else if (mode === "hidden-line") {
        m.wireframe = false;
        m.transparent = false;
        m.opacity = 1;
        m.depthWrite = true;
        if ("map" in m) m.map = null;
        if ("color" in m) (m.color as THREE.Color).setHex(0xf8fafc);
      } else {
        m.wireframe = false;
        m.transparent = Boolean(child.userData._origTransparent);
        m.opacity = typeof child.userData._origOpacity === "number" ? child.userData._origOpacity : 1;
        m.depthWrite = true;
        if ("map" in m) m.map = origMap;
        if ("color" in m) (m.color as THREE.Color).setHex(origMap ? origMapColor : origColor);
      }
      m.needsUpdate = true;
    }
  });
}

export function disposeDirectBuiltScene(built: DirectBuiltScene): void {
  built.rootGroup.traverse((child) => {
    if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
      child.geometry?.dispose();
      if (Array.isArray(child.material)) {
        for (const m of child.material) m.dispose();
      } else {
        child.material?.dispose();
      }
    }
  });
}
