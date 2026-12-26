import { buildPartObject3D } from "./parts/factories-3d";
import * as THREE from "three";

export interface IyuPartRecord {
  id: string;
  libraryKey: string;
  position: [number, number, number];
  rotation: [number, number, number];
  size: [number, number, number];
  label: string;
}

export interface IyuLabelRecord {
  partId: string;
  text: string;
}

export interface IyuAnimationRecord {
  id: string;
  targets: string[];
  kind: "rotate" | "oscillate" | "bob" | "slide";
  axis: "x" | "y" | "z";
  speed: number;
}

export interface IyuWireRecord {
  id: string;
  points: [number, number, number][];
  radius: number;
}

export interface ParsedIyuScene {
  parts: IyuPartRecord[];
  labels: IyuLabelRecord[];
  animations: IyuAnimationRecord[];
  wires: IyuWireRecord[];
  cameraHint: { position: [number, number, number]; target: [number, number, number] } | null;
  parseErrors: string[];
}

function asVec3(val: unknown, fallback: [number, number, number]): [number, number, number] {
  if (
    Array.isArray(val) &&
    val.length === 3 &&
    val.every((n) => typeof n === "number" && Number.isFinite(n))
  ) {
    return [val[0] as number, val[1] as number, val[2] as number];
  }
  return fallback;
}

/**
 * Converts relaxed JS object literals (unquoted keys, single-quoted strings,
 * trailing commas) into strict JSON so Builder AI output parses reliably
 * without ever calling `eval()` or `new Function()`.
 */
function parseRelaxedArgs(rawArgs: string): unknown[] {
  try {
    return JSON.parse(`[${rawArgs}]`) as unknown[];
  } catch {
    const normalized = rawArgs
      // Convert single-quoted string literals to double-quoted
      .replace(/'((?:\\.|[^'\\])*)'/g, (_, inner: string) =>
        JSON.stringify(inner.replace(/\\'/g, "'"))
      )
      // Quote unquoted object keys: { id: ... , position: ... }
      .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":')
      // Strip trailing commas before } or ]
      .replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(`[${normalized}]`) as unknown[];
  }
}

/**
 * Safely parses `iyu.*(...)` statements into structured scene instructions
 * WITHOUT calling `eval()` or `new Function()`.
 */
export function parseIyuCodeToScene(code: string): ParsedIyuScene {
  const parts: IyuPartRecord[] = [];
  const labels: IyuLabelRecord[] = [];
  const animations: IyuAnimationRecord[] = [];
  const wires: IyuWireRecord[] = [];
  let cameraHint: ParsedIyuScene["cameraHint"] = null;
  const parseErrors: string[] = [];

  const callRegex = /iyu\.([a-zA-Z]+)\(([\s\S]*?)\)\s*;?/g;
  let match: RegExpExecArray | null;

  while ((match = callRegex.exec(code)) !== null) {
    const method = match[1]!;
    const rawArgs = match[2]!.trim();

    try {
      const parsedArgs = parseRelaxedArgs(rawArgs);
      if (method === "part" && typeof parsedArgs[0] === "string" && typeof parsedArgs[1] === "object" && parsedArgs[1]) {
        const opts = parsedArgs[1] as Record<string, unknown>;
        parts.push({
          id: String(opts.id ?? `part-${parts.length + 1}`),
          libraryKey: parsedArgs[0],
          position: asVec3(opts.position, [0, 0, 0]),
          rotation: asVec3(opts.rotation, [0, 0, 0]),
          size: asVec3(opts.size, [20, 20, 20]),
          label: String(opts.label ?? parsedArgs[0]),
        });
      } else if (
        (method === "box" ||
          method === "cylinder" ||
          method === "sphere" ||
          method === "plate" ||
          method === "tube") &&
        typeof parsedArgs[0] === "object" &&
        parsedArgs[0]
      ) {
        const opts = parsedArgs[0] as Record<string, unknown>;
        parts.push({
          id: String(opts.id ?? `prim-${parts.length + 1}`),
          libraryKey: method,
          position: asVec3(opts.position, [0, 0, 0]),
          rotation: asVec3(opts.rotation, [0, 0, 0]),
          size: asVec3(opts.size, [20, 20, 20]),
          label: String(opts.label ?? method),
        });
      } else if (method === "label" && typeof parsedArgs[0] === "string" && typeof parsedArgs[1] === "string") {
        labels.push({ partId: parsedArgs[0], text: parsedArgs[1] });
      } else if (method === "animate" && typeof parsedArgs[0] === "string" && typeof parsedArgs[1] === "object" && parsedArgs[1]) {
        const opts = parsedArgs[1] as Record<string, unknown>;
        animations.push({
          id: parsedArgs[0],
          targets: Array.isArray(opts.targets) ? opts.targets.map(String) : [],
          kind: (["rotate", "oscillate", "bob", "slide"].includes(String(opts.kind))
            ? opts.kind
            : "rotate") as IyuAnimationRecord["kind"],
          axis: (["x", "y", "z"].includes(String(opts.axis)) ? opts.axis : "y") as IyuAnimationRecord["axis"],
          speed: typeof opts.speed === "number" && Number.isFinite(opts.speed) ? opts.speed : 1.0,
        });
      } else if (method === "wire" && typeof parsedArgs[0] === "string" && Array.isArray(parsedArgs[1])) {
        const pts = parsedArgs[1]
          .filter((p) => Array.isArray(p) && p.length === 3)
          .map((p) => asVec3(p, [0, 0, 0]));
        const opts = (parsedArgs[2] ?? {}) as Record<string, unknown>;
        wires.push({
          id: parsedArgs[0],
          points: pts,
          radius: typeof opts.radius === "number" && Number.isFinite(opts.radius) ? opts.radius : 1.0,
        });
      } else if (method === "camera" && typeof parsedArgs[0] === "object" && parsedArgs[0]) {
        const opts = parsedArgs[0] as Record<string, unknown>;
        cameraHint = {
          position: asVec3(opts.position, [220, 180, 220]),
          target: asVec3(opts.target, [0, 25, 0]),
        };
      }
    } catch {
      parseErrors.push(`Could not parse arguments for iyu.${method}(...)`);
    }
  }

  return { parts, labels, animations, wires, cameraHint, parseErrors };
}

export interface BuiltThreeScene {
  rootGroup: THREE.Group;
  partObjects: Map<string, THREE.Object3D>;
  basePositions: Map<string, THREE.Vector3>;
  baseRotations: Map<string, THREE.Euler>;
  triangleCount: number;
  drawCalls: number;
  labels: IyuLabelRecord[];
  animations: IyuAnimationRecord[];
  cameraHint: ParsedIyuScene["cameraHint"];
}

export function buildThreeSceneFromIyu(parsed: ParsedIyuScene): BuiltThreeScene {
  const rootGroup = new THREE.Group();
  const partObjects = new Map<string, THREE.Object3D>();
  const basePositions = new Map<string, THREE.Vector3>();
  const baseRotations = new Map<string, THREE.Euler>();

  let triangleCount = 0;
  let drawCalls = 0;

  for (const p of parsed.parts) {
    const obj = buildPartObject3D(p.libraryKey, { size: p.size, id: p.id });
    obj.name = p.id;
    obj.userData = { partId: p.id, libraryKey: p.libraryKey, label: p.label, size: p.size };
    obj.position.set(p.position[0], p.position[1], p.position[2]);
    obj.rotation.set(
      THREE.MathUtils.degToRad(p.rotation[0]),
      THREE.MathUtils.degToRad(p.rotation[1]),
      THREE.MathUtils.degToRad(p.rotation[2])
    );

    obj.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.userData = { ...child.userData, partId: p.id };
        drawCalls += 1;
        const geo = child.geometry;
        if (geo.index) {
          triangleCount += geo.index.count / 3;
        } else {
          const posAttr = geo.getAttribute("position");
          if (posAttr) triangleCount += posAttr.count / 3;
        }
      }
    });

    rootGroup.add(obj);
    partObjects.set(p.id, obj);
    basePositions.set(p.id, obj.position.clone());
    baseRotations.set(p.id, obj.rotation.clone());
  }

  for (const w of parsed.wires) {
    if (w.points.length < 2) continue;
    const curve = new THREE.CatmullRomCurve3(
      w.points.map(([x, y, z]) => new THREE.Vector3(x, y, z))
    );
    const tubeGeo = new THREE.TubeGeometry(curve, 18, Math.max(0.5, w.radius), 8, false);
    const mat = new THREE.MeshStandardMaterial({ color: 0xe8b04a, roughness: 0.45, metalness: 0.15 });
    const mesh = new THREE.Mesh(tubeGeo, mat);
    mesh.name = w.id;
    rootGroup.add(mesh);
    drawCalls += 1;
    triangleCount += tubeGeo.index ? tubeGeo.index.count / 3 : 0;
  }

  return {
    rootGroup,
    partObjects,
    basePositions,
    baseRotations,
    triangleCount: Math.round(triangleCount),
    drawCalls,
    labels: parsed.labels,
    animations: parsed.animations,
    cameraHint: parsed.cameraHint,
  };
}

export function disposeThreeGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.geometry.dispose();
      if (Array.isArray(child.material)) {
        for (const m of child.material) m.dispose();
      } else {
        child.material.dispose();
      }
    }
  });
}
