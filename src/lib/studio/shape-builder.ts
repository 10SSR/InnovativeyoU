import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import {
  SHAPE_COLOR_PALETTE,
  type FreeformShape,
  type MaterialRole,
} from "./spec-v2";

function getMaterialProps(role: MaterialRole): {
  roughness: number;
  metalness: number;
  transparent?: boolean;
  opacity?: number;
} {
  switch (role) {
    case "glass":
      return { roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.55 };
    case "metal":
      return { roughness: 0.25, metalness: 0.85 };
    case "rubber":
      return { roughness: 0.9, metalness: 0.02 };
    case "dark":
      return { roughness: 0.6, metalness: 0.15 };
    case "accent":
      return { roughness: 0.3, metalness: 0.35 };
    case "body":
    default:
      return { roughness: 0.35, metalness: 0.25 };
  }
}

function createShapeMaterial(shape: FreeformShape): THREE.MeshStandardMaterial {
  const hex = SHAPE_COLOR_PALETTE[shape.colorToken] ?? SHAPE_COLOR_PALETTE[shape.materialRole] ?? "#334155";
  const props = getMaterialProps(shape.materialRole);
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(hex),
    roughness: props.roughness,
    metalness: props.metalness,
    ...(props.transparent ? { transparent: true, opacity: props.opacity } : {}),
  });
}

function buildSingleGeometry(shape: FreeformShape): THREE.BufferGeometry {
  const [w, h, d] = shape.size;

  switch (shape.kind) {
    case "box": {
      const minDim = Math.min(w, h, d);
      const radius = Math.min(4.2, minDim * 0.085);
      if (radius >= 0.45) {
        return new RoundedBoxGeometry(w, h, d, 2, radius);
      }
      return new THREE.BoxGeometry(w, h, d);
    }
    case "cylinder":
      return new THREE.CylinderGeometry(w / 2, w / 2, h, 28);
    case "cone":
      return new THREE.ConeGeometry(Math.max(w, d) / 2, h, 28);
    case "sphere": {
      const geo = new THREE.SphereGeometry(0.5, 24, 16);
      geo.scale(w, h, d);
      return geo;
    }
    case "capsule": {
      const r = Math.max(0.5, Math.min(w, d) / 2);
      const len = Math.max(0.5, h - r * 2);
      // Use crisp octagonal facets so finger/limb silhouettes project cleanly onto 2D CAD sheets.
      const geo = new THREE.CapsuleGeometry(r, len, 3, 8);
      return geo;
    }
    case "torus": {
      const majorR = Math.max(1, Math.min(w, d) * 0.38);
      const tubeR = Math.max(0.5, Math.min(h / 2, majorR * 0.45));
      const geo = new THREE.TorusGeometry(majorR, tubeR, 12, 28);
      geo.rotateX(Math.PI / 2);
      return geo;
    }
    case "wedge": {
      const s = new THREE.Shape();
      s.moveTo(-w / 2, -h / 2);
      s.lineTo(w / 2, -h / 2);
      s.lineTo(-w / 2, h / 2);
      s.closePath();
      const bevT = Math.min(1.8, d * 0.08);
      const bevS = Math.min(1.4, Math.min(w, h) * 0.06);
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: Math.max(0.5, d),
        bevelEnabled: bevT > 0.15 && bevS > 0.15,
        bevelThickness: bevT,
        bevelSize: bevS,
        bevelSegments: 2,
      });
      geo.center();
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const cur = new THREE.Vector3();
      bb.getSize(cur);
      geo.scale(
        cur.x > 0.001 ? w / cur.x : 1,
        cur.y > 0.001 ? h / cur.y : 1,
        cur.z > 0.001 ? d / cur.z : 1
      );
      return geo;
    }
    case "extrude": {
      const pts = shape.profile && shape.profile.length >= 3
        ? shape.profile
        : [
            [-0.5, -0.5],
            [0.5, -0.5],
            [0.35, 0.5],
            [-0.5, 0.35],
          ];
      const poly = new THREE.Shape();
      pts.forEach(([x, y], idx) => {
        if (idx === 0) poly.moveTo(x, y);
        else poly.lineTo(x, y);
      });
      poly.closePath();
      const depth = shape.depth ?? d;
      const geo = new THREE.ExtrudeGeometry(poly, {
        depth: Math.max(0.5, depth),
        bevelEnabled: true,
        bevelThickness: Math.min(1.5, depth * 0.08),
        bevelSize: Math.min(1.2, Math.max(w, h) * 0.015),
        bevelSegments: 2,
      });
      geo.center();
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const cur = new THREE.Vector3();
      bb.getSize(cur);
      geo.scale(
        cur.x > 0.001 ? w / cur.x : 1,
        cur.y > 0.001 ? h / cur.y : 1,
        cur.z > 0.001 ? d / cur.z : 1
      );
      return geo;
    }
    case "revolve": {
      const pts = shape.profile && shape.profile.length >= 2
        ? shape.profile
        : [
            [0.01, -0.5],
            [0.5, -0.35],
            [0.5, 0.2],
            [0.2, 0.5],
            [0.01, 0.5],
          ];
      const v2 = pts.map(([r, y]) => new THREE.Vector2(Math.max(0.01, r), y));
      // 12 radial facets give crisp fuselage/nosecone crease lines in 2D CAD projections (30° >= 28°).
      const geo = new THREE.LatheGeometry(v2, 12);
      geo.computeBoundingBox();
      const bb = geo.boundingBox!;
      const cur = new THREE.Vector3();
      bb.getSize(cur);
      geo.center();
      geo.scale(
        cur.x > 0.001 ? w / cur.x : 1,
        cur.y > 0.001 ? h / cur.y : 1,
        cur.z > 0.001 ? d / cur.z : 1
      );
      return geo;
    }
    case "loft": {
      const sections = shape.sections;
      if (sections && sections.length >= 2 && sections.every((r) => r.length >= 3)) {
        const ringLen = sections[0]!.length;
        const normalized = sections.filter((r) => r.length === ringLen);
        if (normalized.length >= 2) {
          const verts: number[] = [];
          const indices: number[] = [];
          for (const ring of normalized) {
            for (const [x, y, z] of ring) verts.push(x, y, z);
          }
          for (let s = 0; s < normalized.length - 1; s++) {
            const baseA = s * ringLen;
            const baseB = (s + 1) * ringLen;
            for (let k = 0; k < ringLen; k++) {
              const kn = (k + 1) % ringLen;
              indices.push(baseA + k, baseB + k, baseB + kn);
              indices.push(baseA + k, baseB + kn, baseA + kn);
            }
          }
          const geo = new THREE.BufferGeometry();
          geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
          geo.setIndex(indices);
          geo.computeVertexNormals();
          geo.center();
          return geo;
        }
      }
      return new THREE.BoxGeometry(w, h, d);
    }
    default:
      return new THREE.BoxGeometry(w, h, d);
  }
}

export interface ExpandedShapeInstance {
  instanceId: string;
  shape: FreeformShape;
  group: THREE.Group;
  position: [number, number, number];
  rotation: [number, number, number];
}

/**
 * Builds Three.js Groups for a FreeformShape, expanding `mirrorX` and `array` (linear/polar).
 */
export function buildFreeformShapeInstances(shape: FreeformShape): ExpandedShapeInstance[] {
  const mat = createShapeMaterial(shape);
  const baseGeo = buildSingleGeometry(shape);

  const transforms: Array<{
    suffix: string;
    pos: [number, number, number];
    rot: [number, number, number];
  }> = [];

  if (shape.array && shape.array.count > 1) {
    const arr = shape.array;
    if (arr.type === "linear") {
      const off = arr.offset ?? [0, 0, 20];
      for (let i = 0; i < arr.count; i++) {
        transforms.push({
          suffix: `_a${i}`,
          pos: [
            shape.position[0] + off[0] * i,
            shape.position[1] + off[1] * i,
            shape.position[2] + off[2] * i,
          ],
          rot: shape.rotation,
        });
      }
    } else {
      const radius = arr.radius ?? Math.hypot(shape.position[0], shape.position[2]);
      const axis = arr.axis ?? "y";
      for (let i = 0; i < arr.count; i++) {
        const angle = (i / arr.count) * Math.PI * 2;
        const deg = (angle * 180) / Math.PI;
        if (axis === "y") {
          transforms.push({
            suffix: `_p${i}`,
            pos: [Math.cos(angle) * radius, shape.position[1], Math.sin(angle) * radius],
            rot: [shape.rotation[0], shape.rotation[1] + deg, shape.rotation[2]],
          });
        } else {
          transforms.push({
            suffix: `_p${i}`,
            pos: [shape.position[0], Math.cos(angle) * radius, Math.sin(angle) * radius],
            rot: [shape.rotation[0] + deg, shape.rotation[1], shape.rotation[2]],
          });
        }
      }
    }
  } else {
    transforms.push({ suffix: "", pos: shape.position, rot: shape.rotation });
  }

  // Mirror across Z (the vehicle/body left-right symmetry axis in X-forward Studio coordinates)
  const withMirrors = [...transforms];
  if (shape.mirrorX) {
    for (const tr of transforms) {
      if (Math.abs(tr.pos[2]) > 0.5) {
        withMirrors.push({
          suffix: `${tr.suffix}_m`,
          pos: [tr.pos[0], tr.pos[1], -tr.pos[2]],
          rot: [-tr.rot[0], -tr.rot[1], tr.rot[2]],
        });
      }
    }
  }

  return withMirrors.map((tr) => {
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(baseGeo.clone(), mat.clone());
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    return {
      instanceId: `${shape.id}${tr.suffix}`,
      shape,
      group: g,
      position: tr.pos,
      rotation: tr.rot,
    };
  });
}
