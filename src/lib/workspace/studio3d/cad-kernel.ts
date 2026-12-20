import * as THREE from "three";
import JSZip from "jszip";

export interface MeshMetrics {
  sizeX: number;
  sizeY: number;
  sizeZ: number;
  volumeMm3: number;
  triangleCount: number;
  min: [number, number, number];
  max: [number, number, number];
}

export interface ReferenceBoardBody {
  id: string;
  name: string;
  lengthMm: number;
  widthMm: number;
  heightMm: number;
}

export const REFERENCE_BOARDS: ReferenceBoardBody[] = [
  { id: "uno", name: "Arduino Uno R3", lengthMm: 68.6, widthMm: 53.4, heightMm: 14.0 },
  { id: "esp32", name: "ESP32 DevKit V1", lengthMm: 51.5, widthMm: 28.3, heightMm: 12.0 },
  { id: "pico", name: "Raspberry Pi Pico", lengthMm: 51.0, widthMm: 21.0, heightMm: 4.0 },
  { id: "hcsr04", name: "Ultrasonic HC-SR04", lengthMm: 45.0, widthMm: 20.0, heightMm: 15.0 },
];

export function createSketchExtrudeGeometry({
  widthMm,
  depthMm,
  heightMm,
  filletMm = 0,
}: {
  widthMm: number;
  depthMm: number;
  heightMm: number;
  filletMm?: number;
}): THREE.BufferGeometry {
  const w = Math.max(1, widthMm);
  const d = Math.max(1, depthMm);
  const h = Math.max(1, heightMm);
  const r = Math.min(Math.max(0, filletMm), Math.min(w, d) / 2 - 0.1);

  const shape = new THREE.Shape();
  const hw = w / 2;
  const hd = d / 2;

  if (r > 0.05) {
    shape.moveTo(-hw + r, -hd);
    shape.lineTo(hw - r, -hd);
    shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
    shape.lineTo(hw, hd - r);
    shape.quadraticCurveTo(hw, hd, hw - r, hd);
    shape.lineTo(-hw + r, hd);
    shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
    shape.lineTo(-hw, -hd + r);
    shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
  } else {
    shape.moveTo(-hw, -hd);
    shape.lineTo(hw, -hd);
    shape.lineTo(hw, hd);
    shape.lineTo(-hw, hd);
    shape.closePath();
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: h,
    bevelEnabled: false,
    curveSegments: 12,
  });
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, 0, -geo.boundingBox.min.z);
  }
  return geo;
}

export function createEnclosureGeometry({
  innerLengthMm,
  innerWidthMm,
  innerHeightMm,
  wallMm = 2.4,
  filletMm = 2,
}: {
  innerLengthMm: number;
  innerWidthMm: number;
  innerHeightMm: number;
  wallMm?: number;
  filletMm?: number;
}): THREE.BufferGeometry {
  const outerL = innerLengthMm + wallMm * 2;
  const outerW = innerWidthMm + wallMm * 2;
  const outerH = innerHeightMm + wallMm;
  return createSketchExtrudeGeometry({
    widthMm: outerL,
    depthMm: outerW,
    heightMm: outerH,
    filletMm,
  });
}

export function computeMeshMetrics(geometry: THREE.BufferGeometry): MeshMetrics {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = nonIndexed.getAttribute("position");
  nonIndexed.computeBoundingBox();
  const bb = nonIndexed.boundingBox ?? new THREE.Box3();

  let signedVolume = 0;
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const cross = new THREE.Vector3();

  const triCount = Math.floor(pos.count / 3);
  for (let i = 0; i < triCount; i++) {
    a.fromBufferAttribute(pos, i * 3);
    b.fromBufferAttribute(pos, i * 3 + 1);
    c.fromBufferAttribute(pos, i * 3 + 2);
    cross.crossVectors(b, c);
    signedVolume += a.dot(cross) / 6;
  }

  return {
    sizeX: Number((bb.max.x - bb.min.x).toFixed(3)),
    sizeY: Number((bb.max.y - bb.min.y).toFixed(3)),
    sizeZ: Number((bb.max.z - bb.min.z).toFixed(3)),
    volumeMm3: Number(Math.abs(signedVolume).toFixed(2)),
    triangleCount: triCount,
    min: [bb.min.x, bb.min.y, bb.min.z],
    max: [bb.max.x, bb.max.y, bb.max.z],
  };
}

export function checkAabbCollision(
  a: { min: [number, number, number]; max: [number, number, number] },
  b: { min: [number, number, number]; max: [number, number, number] }
): boolean {
  return (
    a.min[0] <= b.max[0] &&
    a.max[0] >= b.min[0] &&
    a.min[1] <= b.max[1] &&
    a.max[1] >= b.min[1] &&
    a.min[2] <= b.max[2] &&
    a.max[2] >= b.min[2]
  );
}

export function exportGeometryToAsciiStl(
  geometry: THREE.BufferGeometry,
  solidName = "iu_model"
): string {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = nonIndexed.getAttribute("position");
  const lines: string[] = [`solid ${solidName}`];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < Math.floor(pos.count / 3); i++) {
    a.fromBufferAttribute(pos, i * 3);
    b.fromBufferAttribute(pos, i * 3 + 1);
    c.fromBufferAttribute(pos, i * 3 + 2);
    ab.subVectors(b, a);
    ac.subVectors(c, a);
    n.crossVectors(ab, ac).normalize();

    lines.push(`  facet normal ${n.x.toFixed(6)} ${n.y.toFixed(6)} ${n.z.toFixed(6)}`);
    lines.push("    outer loop");
    lines.push(`      vertex ${a.x.toFixed(4)} ${a.y.toFixed(4)} ${a.z.toFixed(4)}`);
    lines.push(`      vertex ${b.x.toFixed(4)} ${b.y.toFixed(4)} ${b.z.toFixed(4)}`);
    lines.push(`      vertex ${c.x.toFixed(4)} ${c.y.toFixed(4)} ${c.z.toFixed(4)}`);
    lines.push("    endloop");
    lines.push("  endfacet");
  }
  lines.push(`endsolid ${solidName}`);
  return lines.join("\n");
}

export function parseAsciiStl(stlText: string): THREE.BufferGeometry {
  const vertices: number[] = [];
  const vRe =
    /vertex\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)\s+([+-]?\d*\.?\d+(?:[eE][+-]?\d+)?)/g;
  let m: RegExpExecArray | null;
  while ((m = vRe.exec(stlText)) !== null) {
    vertices.push(Number(m[1]), Number(m[2]), Number(m[3]));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

export function parseObjToGeometry(objText: string): THREE.BufferGeometry {
  const rawVerts: [number, number, number][] = [];
  const outVerts: number[] = [];

  for (const rawLine of objText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("v ")) {
      const parts = line.split(/\s+/);
      rawVerts.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
    } else if (line.startsWith("f ")) {
      const parts = line.split(/\s+/).slice(1);
      const idxs = parts.map((p) => parseInt(p.split("/")[0]!, 10) - 1);
      for (let i = 1; i + 1 < idxs.length; i++) {
        const tri = [idxs[0]!, idxs[i]!, idxs[i + 1]!];
        for (const vi of tri) {
          const v = rawVerts[vi];
          if (v) outVerts.push(v[0], v[1], v[2]);
        }
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(outVerts, 3));
  geo.computeVertexNormals();
  return geo;
}

export async function exportGeometryTo3mfBlob(
  geometry: THREE.BufferGeometry,
  modelName = "iu_model"
): Promise<Blob> {
  const nonIndexed = geometry.index ? geometry.toNonIndexed() : geometry;
  const pos = nonIndexed.getAttribute("position");
  const vertsXml: string[] = [];
  const trisXml: string[] = [];

  for (let i = 0; i < pos.count; i++) {
    vertsXml.push(
      `<vertex x="${pos.getX(i).toFixed(4)}" y="${pos.getY(i).toFixed(4)}" z="${pos.getZ(i).toFixed(4)}" />`
    );
  }
  for (let i = 0; i + 2 < pos.count; i += 3) {
    trisXml.push(`<triangle v1="${i}" v2="${i + 1}" v3="${i + 2}" />`);
  }

  const modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
  <resources>
    <object id="1" name="${modelName}" type="model">
      <mesh>
        <vertices>${vertsXml.join("")}</vertices>
        <triangles>${trisXml.join("")}</triangles>
      </mesh>
    </object>
  </resources>
  <build><item objectid="1" /></build>
</model>`;

  const zip = new JSZip();
  zip.file("3D/3dmodel.model", modelXml);
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml" /></Types>`
  );
  return zip.generateAsync({ type: "blob" });
}

export async function parse3mfToGeometry(buffer: ArrayBuffer): Promise<THREE.BufferGeometry> {
  const zip = await JSZip.loadAsync(buffer);
  const modelEntry = Object.values(zip.files).find((f) => f.name.endsWith(".model"));
  if (!modelEntry) throw new Error("No .model file inside 3MF archive");
  const xml = await modelEntry.async("text");

  const verts: [number, number, number][] = [];
  const vRe = /<vertex\s+[^>]*x="([^"]+)"[^>]*y="([^"]+)"[^>]*z="([^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = vRe.exec(xml)) !== null) {
    verts.push([Number(m[1]), Number(m[2]), Number(m[3])]);
  }

  const outVerts: number[] = [];
  const tRe = /<triangle\s+[^>]*v1="(\d+)"[^>]*v2="(\d+)"[^>]*v3="(\d+)"/g;
  while ((m = tRe.exec(xml)) !== null) {
    const a = verts[Number(m[1])];
    const b = verts[Number(m[2])];
    const c = verts[Number(m[3])];
    if (a && b && c) {
      outVerts.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(outVerts, 3));
  geo.computeVertexNormals();
  return geo;
}
