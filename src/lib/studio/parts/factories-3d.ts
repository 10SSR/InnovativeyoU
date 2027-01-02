import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildCadPackObject3D } from "./factories-3d-cad";

export interface Factory3DOptions {
  size: [number, number, number];
  id?: string;
}

function fitGroupToSize(group: THREE.Group, targetSize: [number, number, number]): THREE.Group {
  const box = new THREE.Box3().setFromObject(group);
  const currentSize = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(currentSize);
  box.getCenter(center);

  const sx = currentSize.x > 0.001 ? targetSize[0] / currentSize.x : 1;
  const sy = currentSize.y > 0.001 ? targetSize[1] / currentSize.y : 1;
  const sz = currentSize.z > 0.001 ? targetSize[2] / currentSize.z : 1;

  for (const child of group.children) {
    child.position.sub(center);
  }
  const wrapper = new THREE.Group();
  wrapper.scale.set(sx, sy, sz);
  wrapper.add(group);

  const root = new THREE.Group();
  root.add(wrapper);
  return root;
}

function mat(
  color: number,
  roughness = 0.5,
  metalness = 0.15,
  opts?: Partial<THREE.MeshStandardMaterialParameters>
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...opts });
}

function addBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: number,
  roughness = 0.5,
  metalness = 0.15
) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, roughness, metalness));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addRoundBox(
  parent: THREE.Group,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: number,
  roughness = 0.48,
  metalness = 0.12,
  radius?: number
) {
  const r = Math.min(radius ?? Math.min(w, h, d) * 0.14, Math.min(w, h, d) * 0.34);
  const geo = r > 0.08 ? new RoundedBoxGeometry(w, h, d, 2, r) : new THREE.BoxGeometry(w, h, d);
  const mesh = new THREE.Mesh(geo, mat(color, roughness, metalness));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addCyl(
  parent: THREE.Group,
  rt: number,
  rb: number,
  h: number,
  x: number,
  y: number,
  z: number,
  color: number,
  segs = 20,
  roughness = 0.4,
  metalness = 0.2
) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(rt, rb, h, segs),
    mat(color, roughness, metalness)
  );
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** Merges multiple translated/rotated geometries into a single draw call. */
function addMerged(
  parent: THREE.Group,
  geos: THREE.BufferGeometry[],
  color: number,
  roughness = 0.35,
  metalness = 0.85
) {
  if (geos.length === 0) return;
  const normalized = geos.map((raw) => {
    const g = raw.index ? raw.toNonIndexed() : raw;
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    g.deleteAttribute("uv");
    return g;
  });
  const merged = mergeGeometries(normalized, false);
  for (const g of geos) g.dispose();
  for (const g of normalized) if (!geos.includes(g)) g.dispose();
  if (!merged) return;
  parent.add(new THREE.Mesh(merged, mat(color, roughness, metalness)));
}

function addPinRow(
  parent: THREE.Group,
  count: number,
  pitch: number,
  x: number,
  y: number,
  z: number,
  pinW: number,
  pinH: number,
  color = 0xe6b83f
) {
  const geos: THREE.BufferGeometry[] = [];
  const start = -((count - 1) * pitch) / 2;
  for (let i = 0; i < count; i++) {
    const g = new THREE.BoxGeometry(pinW, pinH, pinW);
    g.translate(x + start + i * pitch, y, z);
    geos.push(g);
  }
  addMerged(parent, geos, color, 0.22, 0.94);
}

function addMountingRings(
  parent: THREE.Group,
  coords: Array<[number, number]>,
  y: number,
  outerR: number,
  height: number
) {
  const rings: THREE.BufferGeometry[] = [];
  const holes: THREE.BufferGeometry[] = [];
  for (const [x, z] of coords) {
    const r = new THREE.CylinderGeometry(outerR, outerR, height, 12);
    r.translate(x, y, z);
    rings.push(r);
    const h = new THREE.CylinderGeometry(outerR * 0.56, outerR * 0.56, height + 0.25, 10);
    h.translate(x, y, z);
    holes.push(h);
  }
  addMerged(parent, rings, 0xe6b83f, 0.24, 0.92);
  addMerged(parent, holes, 0x0f172a, 0.85, 0.05);
}

/** Merges realistic 0603/0805 SMD resistor/capacitor arrays & silver solder end-caps in 3 draw calls max. */
function addSmdCluster(
  parent: THREE.Group,
  items: Array<[number, number, number, "cap" | "res" | "led_g" | "led_r" | "led_a", number?]>
) {
  const caps: THREE.BufferGeometry[] = [];
  const res: THREE.BufferGeometry[] = [];
  const ledsG: THREE.BufferGeometry[] = [];
  const ledsR: THREE.BufferGeometry[] = [];
  const ledsA: THREE.BufferGeometry[] = [];
  const ends: THREE.BufferGeometry[] = [];
  for (const [x, y, z, kind, rot = 0] of items) {
    const cw = kind === "res" ? 1.8 : 2.1;
    const ch = 0.72;
    const cd = kind === "res" ? 1.0 : 1.2;
    const body = new THREE.BoxGeometry(cw * 0.68, ch, cd);
    if (rot) body.rotateY(rot);
    body.translate(x, y, z);
    if (kind === "cap") caps.push(body);
    else if (kind === "res") res.push(body);
    else if (kind === "led_g") ledsG.push(body);
    else if (kind === "led_r") ledsR.push(body);
    else ledsA.push(body);

    for (const side of [-1, 1]) {
      const cap = new THREE.BoxGeometry(cw * 0.2, ch * 1.05, cd * 1.02);
      cap.translate(side * cw * 0.4, 0, 0);
      if (rot) cap.rotateY(rot);
      cap.translate(x, y, z);
      ends.push(cap);
    }
  }
  if (caps.length) addMerged(parent, caps, 0xb58d58, 0.38, 0.06);
  if (res.length) addMerged(parent, res, 0x1e2430, 0.42, 0.14);
  if (ledsG.length) addMerged(parent, ledsG, 0x22c55e, 0.18, 0.05);
  if (ledsR.length) addMerged(parent, ledsR, 0xef4444, 0.18, 0.05);
  if (ledsA.length) addMerged(parent, ledsA, 0xf59e0b, 0.18, 0.05);
  if (ends.length) addMerged(parent, ends, 0xd8dee6, 0.2, 0.94);
}

/**
 * Recognizable, detailed Three.js geometry factories for all Studio parts.
 * Coordinates: X right, Y up, Z toward viewer, millimetres.
 * Uses RoundedBoxGeometry + merged micro-details to stay crisp and under draw-call budgets.
 */
export function buildPartObject3D(libraryKey: string, opts: Factory3DOptions): THREE.Group {
  const g = new THREE.Group();
  const [tw, th, td] = opts.size;

  const cadPart = buildCadPackObject3D(libraryKey, opts.size, {
    fitGroupToSize,
    mat,
    addBox,
    addRoundBox,
    addCyl,
    addMerged,
  });
  if (cadPart) return cadPart;

  switch (libraryKey) {
    case "arduino_uno": {
      // Chamfered classic teal PCB + mounting hole rings
      addRoundBox(g, 68.6, 1.8, 53.4, 0, -4, 0, 0x0e7490, 0.48, 0.12, 0.8);
      addMountingRings(
        g,
        [
          [-19, -23.5],
          [-19, 23.5],
          [31, -21],
          [31, 14],
        ],
        -4,
        2.5,
        2.0
      );
      // Brushed USB-B port with recessed dark interior
      addRoundBox(g, 16, 10.8, 12, -26, 2.3, -10, 0xd4dbe4, 0.22, 0.92, 0.8);
      addBox(g, 1.2, 6.2, 7.6, -34, 2.3, -10, 0x111827, 0.7, 0.1);
      // DC Barrel Jack + center pin
      addRoundBox(g, 14, 10.8, 9, -27, 2.3, 16, 0x1e2430, 0.52, 0.1, 0.6);
      const jackHole = addCyl(g, 2.9, 2.9, 1.2, -34, 2.3, 16, 0x090b10, 14, 0.8, 0.05);
      jackHole.rotation.z = Math.PI / 2;
      // ATmega328P DIP-28 + merged silver leads
      addRoundBox(g, 35, 3.6, 8.2, 4, -1.2, 5, 0x141820, 0.42, 0.15, 0.4);
      const leads: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 14; i++) {
        for (const sz of [-4.6, 4.6]) {
          const lg = new THREE.BoxGeometry(0.9, 2.4, 1.1);
          lg.translate(-10.5 + i * 2.25, -2.4, 5 + sz);
          leads.push(lg);
        }
      }
      addMerged(g, leads, 0xd1d5db, 0.24, 0.9);
      // Metallic 16MHz crystal & reset tactile button
      addRoundBox(g, 10.5, 3.4, 4.5, -10, -1.4, -7, 0xd8dee6, 0.2, 0.94, 1.6);
      addRoundBox(g, 6.2, 2.6, 6.2, -26, -1.7, -21, 0xd8dee6, 0.26, 0.88, 0.5);
      addCyl(g, 1.9, 1.9, 1.6, -26, 0.2, -21, 0xef4444, 12, 0.35, 0.05);
      // Dual female headers + ICSP pins
      addRoundBox(g, 48, 8.4, 2.6, 6, 1.1, -24, 0x141820, 0.55, 0.08, 0.25);
      addRoundBox(g, 38, 8.4, 2.6, 10, 1.1, 24, 0x141820, 0.55, 0.08, 0.25);
      addPinRow(g, 3, 2.54, 27, -0.2, -1.5, 0.65, 6.2);
      addPinRow(g, 3, 2.54, 27, -0.2, 1.5, 0.65, 6.2);
      // Dense SMD passives, regulator & status LEDs (merged draw calls)
      addRoundBox(g, 6.2, 1.8, 3.6, -15, -2.2, 14, 0x111827, 0.4, 0.2, 0.25); // 5V regulator
      addSmdCluster(g, [
        [-5, -2.7, -15, "led_g"],
        [-5, -2.7, -11, "led_a"],
        [-5, -2.7, -7, "led_a"],
        [10, -2.7, -15, "led_g"],
        [-10, -2.7, 13, "cap"],
        [-6, -2.7, 13, "cap"],
        [-2, -2.7, 13, "res"],
        [2, -2.7, -14, "res", Math.PI / 2],
        [5.5, -2.7, -14, "cap", Math.PI / 2],
        [14, -2.7, -11, "res"],
        [18, -2.7, -11, "cap"],
        [22, -2.7, -14, "cap"],
        [22, -2.7, -10, "res"],
        [24, -2.7, 12, "cap", Math.PI / 2],
        [20, -2.7, 15, "res"],
      ]);
      // Dual electrolytic smoothing caps next to DC jack
      for (const cx of [-11, -4]) {
        addCyl(g, 2.8, 2.8, 6.0, cx, -0.2, 18.5, 0xd4dbe4, 16, 0.22, 0.92);
      }
      return fitGroupToSize(g, opts.size);
    }

    case "arduino_nano": {
      addRoundBox(g, 45, 1.8, 18, 0, 0, 0, 0x0e7490, 0.48, 0.12, 0.6);
      addRoundBox(g, 9.2, 4.0, 7.6, -20, 2.6, 0, 0xd4dbe4, 0.22, 0.92, 0.7);
      addBox(g, 1.0, 2.1, 5.4, -24.6, 2.6, 0, 0x111827, 0.75, 0.1);
      const qfp = addRoundBox(g, 7, 1.2, 7, 2, 1.4, 0, 0x141820, 0.4, 0.18, 0.25);
      qfp.rotation.y = Math.PI / 4;
      addRoundBox(g, 4, 1.8, 3, 12, 1.7, 0, 0xef4444, 0.4, 0.08, 0.35);
      addPinRow(g, 15, 2.54, 0, -3.5, -7.5, 0.65, 6.5);
      addPinRow(g, 15, 2.54, 0, -3.5, 7.5, 0.65, 6.5);
      addMountingRings(
        g,
        [
          [-20.5, -7.2],
          [-20.5, 7.2],
          [20.5, -7.2],
          [20.5, 7.2],
        ],
        0,
        1.5,
        2.0
      );
      return fitGroupToSize(g, opts.size);
    }

    case "esp32_devkit": {
      addRoundBox(g, 51.5, 1.8, 28.3, 0, -2, 0, 0x1e2430, 0.5, 0.12, 0.8);
      // Brushed metal ESP-WROOM-32 RF shield + etched band
      addRoundBox(g, 18.2, 3.2, 16.2, 3, 0.5, 0, 0xd4dbe4, 0.22, 0.94, 0.45);
      addBox(g, 11, 0.2, 7.5, 3, 2.15, 0, 0x64748b, 0.55, 0.6);
      // Exposed black PCB Wi-Fi antenna section with gold meander trace
      addBox(g, 6.8, 1.2, 15.8, 15.6, -0.8, 0, 0x0b0f16, 0.52, 0.08);
      addBox(g, 4.2, 0.25, 12.2, 15.6, -0.1, 0, 0xe6b83f, 0.25, 0.9);
      // Micro-USB port with recessed cavity
      addRoundBox(g, 6.4, 2.8, 8.2, -23.5, 0.2, 0, 0xd4dbe4, 0.22, 0.92, 0.6);
      addBox(g, 1.0, 1.4, 5.8, -26.8, 0.2, 0, 0x0b0e14, 0.8, 0.08);
      // EN & BOOT micro tactile buttons + CP2102 + AMS1117 + dense SMD cluster
      for (const sz of [-7.5, 7.5]) {
        addRoundBox(g, 4.2, 2.0, 3.2, -20.5, -0.2, sz, 0xd8dee6, 0.28, 0.85, 0.35);
        addCyl(g, 0.95, 0.95, 1.1, -20.5, 1.0, sz, 0x1e293b, 10, 0.45, 0.1);
      }
      addRoundBox(g, 5.2, 1.1, 5.2, -13, -0.6, 0, 0x111827, 0.4, 0.2, 0.2);
      addRoundBox(g, 4.6, 1.5, 2.8, -11, -0.5, -7.2, 0x141820, 0.42, 0.18, 0.2); // AMS1117
      addSmdCluster(g, [
        [-18, -0.7, 3.8, "led_r"],
        [-18, -0.7, -3.8, "led_g"],
        [-16, -0.7, 7.5, "cap"],
        [-13, -0.7, 7.5, "res"],
        [-10, -0.7, 7.5, "cap"],
        [-7.5, -0.7, 6.2, "res", Math.PI / 2],
        [-7.5, -0.7, -6.2, "cap", Math.PI / 2],
        [-14, -0.7, -6.8, "cap"],
        [-6.5, -0.7, 0, "res"],
        [-6.5, -0.7, 2.8, "cap"],
      ]);
      // Black header bars + real gold pins
      addBox(g, 40.5, 2.2, 2.5, -1, -3.8, -12.5, 0x111827, 0.55, 0.1);
      addBox(g, 40.5, 2.2, 2.5, -1, -3.8, 12.5, 0x111827, 0.55, 0.1);
      addPinRow(g, 15, 2.54, -1, -6.4, -12.5, 0.64, 5.8);
      addPinRow(g, 15, 2.54, -1, -6.4, 12.5, 0.64, 5.8);
      return fitGroupToSize(g, opts.size);
    }

    case "raspberry_pi_pico": {
      addRoundBox(g, 51, 1.6, 21, 0, -0.8, 0, 0x15803d, 0.5, 0.12, 0.6);
      addRoundBox(g, 7.6, 2.8, 6.2, -22, 1.3, 0, 0xd4dbe4, 0.22, 0.92, 0.6);
      addBox(g, 1.0, 1.4, 4.4, -25.8, 1.3, 0, 0x0b0e14, 0.8, 0.08);
      addRoundBox(g, 7, 1.2, 7, 2, 0.6, 0, 0x141820, 0.4, 0.2, 0.2);
      addRoundBox(g, 4.0, 1.6, 3.2, -10.5, 0.8, -4.5, 0xf8fafc, 0.35, 0.08, 0.35);
      addBox(g, 2.0, 0.8, 1.3, -10.5, 0.4, 4.2, 0x22c55e, 0.2, 0.05);
      addPinRow(g, 20, 2.4, 0, 0.5, -9.2, 0.8, 1.4);
      addPinRow(g, 20, 2.4, 0, 0.5, 9.2, 0.8, 1.4);
      addMountingRings(
        g,
        [
          [-23, -8.2],
          [-23, 8.2],
          [23, -8.2],
          [23, 8.2],
        ],
        -0.8,
        1.5,
        1.8
      );
      return fitGroupToSize(g, opts.size);
    }

    case "hc_sr04": {
      addRoundBox(g, 45, 20, 2.0, 0, 0, -5, 0x1d4ed8, 0.48, 0.12, 0.8);
      for (const sx of [-13, 13]) {
        const outer = addCyl(g, 8.1, 8.1, 12, sx, 0, 1.5, 0xd4dbe4, 28, 0.24, 0.92);
        outer.rotation.x = Math.PI / 2;
        const rim = addCyl(g, 6.8, 6.8, 0.9, sx, 0, 7.2, 0x1e2430, 24, 0.72, 0.15);
        rim.rotation.x = Math.PI / 2;
        const mesh = addCyl(g, 4.6, 4.6, 1.0, sx, 0, 7.35, 0x94a3b8, 18, 0.36, 0.82);
        mesh.rotation.x = Math.PI / 2;
      }
      // Quartz crystal + 4 bent pins
      addRoundBox(g, 8.6, 3.2, 3.8, 0, 4.8, -3.2, 0xd8dee6, 0.22, 0.92, 1.2);
      addRoundBox(g, 10.6, 2.4, 2.8, 0, -10.8, -4.5, 0x141820, 0.55, 0.1, 0.25);
      addPinRow(g, 4, 2.54, 0, -11.4, -2.0, 0.65, 5.2);
      return fitGroupToSize(g, opts.size);
    }

    case "ir_obstacle": {
      addRoundBox(g, 32, 1.8, 14, 0, 0, 0, 0x1e3a8a, 0.48, 0.12, 0.6);
      // Dark IR emitter + clear blue photodiode with rounded dome tips
      for (const [sz, col] of [
        [-3.6, 0x111827],
        [3.6, 0x93c5fd],
      ] as const) {
        const body = addCyl(g, 2.5, 2.5, 7.2, -17.5, 1.0, sz, col, 18, 0.14, 0.1);
        body.rotation.z = Math.PI / 2;
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(2.5, 16, 12),
          mat(col, 0.12, 0.08, { transparent: sz > 0, opacity: sz > 0 ? 0.62 : 1 })
        );
        dome.position.set(-21.1, 1.0, sz);
        g.add(dome);
      }
      // Blue trimmer pot with brass cross screw
      addRoundBox(g, 7, 5, 7, 1, 3.3, 0, 0x2563eb, 0.44, 0.08, 0.5);
      addCyl(g, 2.1, 2.1, 0.8, 1, 6.0, 0, 0xe2e8f0, 14, 0.35, 0.4);
      addPinRow(g, 3, 2.54, 15.2, 0.2, 0, 0.62, 1.2);
      return fitGroupToSize(g, opts.size);
    }

    case "mpu6050": {
      addRoundBox(g, 21, 1.6, 16, 0, 0, 0, 0x1d4ed8, 0.48, 0.12, 0.6);
      addRoundBox(g, 4.2, 1.1, 4.2, 0, 1.3, 0, 0x111827, 0.38, 0.2, 0.2);
      addBox(g, 1.8, 0.8, 1.2, 6, 1.2, 4, 0x22c55e, 0.2, 0.05);
      addPinRow(g, 8, 2.2, 0, -2.5, -6.2, 0.6, 4.4);
      addMountingRings(
        g,
        [
          [-8.2, 5.8],
          [8.2, 5.8],
        ],
        0,
        1.5,
        1.8
      );
      return fitGroupToSize(g, opts.size);
    }

    case "l298n": {
      addRoundBox(g, 43, 2.0, 43, 0, -10, 0, 0xb91c1c, 0.48, 0.12, 1.0);
      addMountingRings(
        g,
        [
          [-18.5, -18.5],
          [18.5, -18.5],
          [-18.5, 18.5],
          [18.5, 18.5],
        ],
        -10,
        2.2,
        2.2
      );
      // Dark anodized extruded heatsink with merged cooling fins
      addRoundBox(g, 24, 20.5, 7, 0, 1.2, -9.5, 0x161b24, 0.28, 0.88, 0.5);
      const fins: THREE.BufferGeometry[] = [];
      for (const fx of [-10, -5, 0, 5, 10]) {
        const f = new THREE.BoxGeometry(2.0, 21.5, 13.5);
        f.translate(fx, 1.5, -3.5);
        fins.push(f);
      }
      addMerged(g, fins, 0x1f2733, 0.26, 0.9);
      // Blue screw terminal blocks with silver slotted screw heads
      addRoundBox(g, 8.5, 10.2, 14, -17, -4, 4, 0x2563eb, 0.42, 0.08, 0.5);
      addRoundBox(g, 8.5, 10.2, 14, 17, -4, 4, 0x2563eb, 0.42, 0.08, 0.5);
      addRoundBox(g, 18, 9.6, 10, 0, -4.3, 16, 0x2563eb, 0.42, 0.08, 0.5);
      const screws: THREE.BufferGeometry[] = [];
      for (const [sx, sz] of [
        [-17, 1],
        [-17, 7],
        [17, 1],
        [17, 7],
        [-5, 16],
        [0, 16],
        [5, 16],
      ] as const) {
        const s = new THREE.CylinderGeometry(1.7, 1.7, 1.0, 12);
        s.translate(sx, 1.2, sz);
        screws.push(s);
      }
      addMerged(g, screws, 0xd8dee6, 0.22, 0.92);
      // Dual electrolytic filter capacitors
      for (const cx of [-8.5, 8.5]) {
        addCyl(g, 3.6, 3.6, 9.5, cx, -4.3, 7, 0x111827, 18, 0.4, 0.15);
        addCyl(g, 3.2, 3.2, 0.4, cx, 0.55, 7, 0xd8dee6, 16, 0.22, 0.92);
      }
      return fitGroupToSize(g, opts.size);
    }

    case "sg90_servo": {
      // Translucent royal-blue rounded housing
      addRoundBox(g, 23, 22, 12.2, 0, -2, 0, 0x2563eb, 0.3, 0.08, 1.2);
      addRoundBox(g, 32, 2.6, 12.2, 0, 4.2, 0, 0x2563eb, 0.3, 0.08, 0.8);
      // Side screw holes in mounting ears
      addMountingRings(
        g,
        [
          [-13.8, 0],
          [13.8, 0],
        ],
        4.2,
        1.7,
        2.8
      );
      // Gear boss + secondary idler bump
      addCyl(g, 5.6, 5.6, 4.8, 6, 10.6, 0, 0x2563eb, 20, 0.3, 0.08);
      addCyl(g, 3.2, 3.2, 4.0, 0, 10.2, 0, 0x1d4ed8, 16, 0.3, 0.08);
      // White servo horn + stainless center screw
      addCyl(g, 3.5, 3.5, 2.6, 6, 13.8, 0, 0xf8fafc, 16, 0.38, 0.05);
      addRoundBox(g, 18, 2.0, 4.6, 11.5, 14.5, 0, 0xf8fafc, 0.38, 0.05, 0.9);
      addCyl(g, 1.2, 1.2, 0.8, 6, 15.8, 0, 0xd8dee6, 12, 0.22, 0.92);
      // 3-wire ribbon stub (brown / red / orange)
      addBox(g, 5.5, 1.5, 1.2, -13.5, -9.8, -1.2, 0x78350f, 0.65, 0.05);
      addBox(g, 5.5, 1.5, 1.2, -13.5, -9.8, 0, 0xdc2626, 0.65, 0.05);
      addBox(g, 5.5, 1.5, 1.2, -13.5, -9.8, 1.2, 0xf97316, 0.65, 0.05);
      return fitGroupToSize(g, opts.size);
    }

    case "n20_motor": {
      // Machined brass micro gearbox + mounting face collar + rear solder lugs & heat-shrink boots
      addRoundBox(g, 10, 10.2, 12.2, 5, 0, 0, 0xd4a938, 0.28, 0.9, 0.5);
      addRoundBox(g, 1.2, 10.8, 12.8, 10.2, 0, 0, 0xb88f28, 0.3, 0.9, 0.35);
      // Silver rounded motor barrel + dark plastic rear cap
      const barrel = addCyl(g, 5.8, 5.8, 14.5, -7.2, 0, 0, 0xcbd5e1, 22, 0.24, 0.92);
      barrel.rotation.z = Math.PI / 2;
      const endcap = addCyl(g, 5.6, 5.6, 2.2, -15, 0, 0, 0x1e2430, 20, 0.55, 0.1);
      endcap.rotation.z = Math.PI / 2;
      // Brass copper motor solder lugs + red/black heat-shrink strain-relief boots
      addBox(g, 3.0, 2.0, 0.7, -16.8, 2.5, 0, 0xd97706, 0.28, 0.88);
      addBox(g, 3.0, 2.0, 0.7, -16.8, -2.5, 0, 0xd97706, 0.28, 0.88);
      const bootPos = addCyl(g, 1.35, 1.35, 3.4, -18.2, 2.5, 0, 0xdc2626, 10, 0.55, 0.06);
      bootPos.rotation.z = Math.PI / 2;
      const bootNeg = addCyl(g, 1.35, 1.35, 3.4, -18.2, -2.5, 0, 0x141820, 10, 0.55, 0.06);
      bootNeg.rotation.z = Math.PI / 2;
      // Front bearing boss + steel D-shaft
      const boss = addCyl(g, 2.5, 2.5, 1.4, 10.9, 0, 0, 0xe6b83f, 16, 0.26, 0.9);
      boss.rotation.z = Math.PI / 2;
      const shaft = addCyl(g, 1.5, 1.5, 9.2, 15.8, 0, 0, 0xe2e8f0, 14, 0.18, 0.94);
      shaft.rotation.z = Math.PI / 2;
      return fitGroupToSize(g, opts.size);
    }

    case "tt_motor": {
      // Realistic yellow 1:48 TT dual-shaft gear motor with white U-collar clamp,
      // silver 130 can, black rear end-bell, protruding rotor shaft & brass solder lugs + boots!
      addRoundBox(g, 37, 22, 18.8, 12, 0, 0, 0xfacc15, 0.36, 0.06, 1.2);
      // Molded mounting holes
      const holes: THREE.BufferGeometry[] = [];
      for (const [hx, hy] of [
        [2, 7],
        [2, -7],
        [26, 7],
        [26, -7],
      ] as const) {
        const hh = new THREE.CylinderGeometry(1.7, 1.7, 20, 12);
        hh.rotateX(Math.PI / 2);
        hh.translate(hx, hy, 0);
        holes.push(hh);
      }
      addMerged(g, holes, 0x94a3b8, 0.45, 0.3);
      // White snap-on U-collar retention strap
      addRoundBox(g, 11.5, 23.2, 20.6, -9.5, 0, 0, 0xf1f5f9, 0.44, 0.04, 1.0);
      // Silver 130 brushed motor can + black rear end-bell + protruding rear shaft
      const can = addCyl(g, 9.4, 9.4, 24, -14, 0, 0, 0xd4dbe4, 24, 0.24, 0.92);
      can.rotation.z = Math.PI / 2;
      const bell = addCyl(g, 9.2, 9.2, 4.2, -26.5, 0, 0, 0x181c22, 22, 0.58, 0.08);
      bell.rotation.z = Math.PI / 2;
      const rearShaft = addCyl(g, 1.1, 1.1, 4.0, -29.8, 0, 0, 0xd8dee6, 12, 0.18, 0.94);
      rearShaft.rotation.z = Math.PI / 2;
      // Brass solder lugs + red/black heat-shrink boots
      addBox(g, 3.8, 2.2, 0.9, -29.0, 5.2, 0, 0xd97706, 0.28, 0.88);
      addBox(g, 3.8, 2.2, 0.9, -29.0, -5.2, 0, 0xd97706, 0.28, 0.88);
      const bP = addCyl(g, 1.6, 1.6, 4.2, -31.2, 5.2, 0, 0xdc2626, 10, 0.55, 0.06);
      bP.rotation.z = Math.PI / 2;
      const bN = addCyl(g, 1.6, 1.6, 4.2, -31.2, -5.2, 0, 0x141820, 10, 0.55, 0.06);
      bN.rotation.z = Math.PI / 2;
      // White dual output shaft with boss
      const outBoss = addCyl(g, 3.4, 3.4, 21.5, 22, 0, 0, 0xf8fafc, 18, 0.4, 0.05);
      outBoss.rotation.x = Math.PI / 2;
      const outShaft = addCyl(g, 2.7, 2.7, 36.5, 22, 0, 0, 0xe2e8f0, 16, 0.36, 0.06);
      outShaft.rotation.x = Math.PI / 2;
      return fitGroupToSize(g, opts.size);
    }

    case "wheel": {
      // Sculpted rubber tire + merged radial tread lugs + 5-spoke rim + metal hub
      const tire = addCyl(g, 31.2, 31.2, 26, 0, 0, 0, 0x181c22, 36, 0.88, 0.04);
      tire.rotation.z = Math.PI / 2;
      const lugs: THREE.BufferGeometry[] = [];
      const lugCount = 24;
      for (let i = 0; i < lugCount; i++) {
        const ang = (i * Math.PI * 2) / lugCount;
        const lg = new THREE.BoxGeometry(24.5, 2.2, 3.6);
        lg.rotateX(ang);
        lg.translate(0, Math.cos(ang) * 31.2, Math.sin(ang) * 31.2);
        lugs.push(lg);
      }
      addMerged(g, lugs, 0x111419, 0.92, 0.02);
      // Outer yellow rim dish + recessed dark barrel
      const rimDish = addCyl(g, 21.8, 21.8, 26.8, 0, 0, 0, 0x1f2630, 28, 0.45, 0.15);
      rimDish.rotation.z = Math.PI / 2;
      const rimRing = new THREE.TorusGeometry(19.2, 2.8, 10, 28);
      rimRing.rotateY(Math.PI / 2);
      const rLeft = new THREE.Mesh(rimRing, mat(0xfacc15, 0.34, 0.12));
      rLeft.position.x = 12.2;
      const rRight = new THREE.Mesh(rimRing, mat(0xfacc15, 0.34, 0.12));
      rRight.position.x = -12.2;
      g.add(rLeft, rRight);
      // 5 sculpted yellow spokes on both faces (merged!)
      const spokes: THREE.BufferGeometry[] = [];
      for (const sx of [-12.6, 12.6]) {
        for (let i = 0; i < 5; i++) {
          const ang = (i * Math.PI * 2) / 5;
          const sp = new THREE.BoxGeometry(2.8, 18.5, 5.2);
          sp.translate(0, 9.5, 0);
          sp.rotateX(ang);
          sp.translate(sx, 0, 0);
          spokes.push(sp);
        }
      }
      addMerged(g, spokes, 0xfacc15, 0.34, 0.12);
      // Center hub + brushed metal axle nut
      const hub = addCyl(g, 6.8, 6.8, 28.4, 0, 0, 0, 0xfacc15, 18, 0.36, 0.12);
      hub.rotation.z = Math.PI / 2;
      const nut = addCyl(g, 3.6, 3.6, 29.8, 0, 0, 0, 0xd8dee6, 6, 0.22, 0.92);
      nut.rotation.z = Math.PI / 2;
      return fitGroupToSize(g, opts.size);
    }

    case "cell_18650": {
      const body = addCyl(g, 9, 9, 63, 0, 0, 0, 0x059669, 28, 0.3, 0.15);
      body.rotation.z = Math.PI / 2;
      const insul = addCyl(g, 8.2, 8.2, 1.2, 31.8, 0, 0, 0xf8fafc, 22, 0.45, 0.05);
      insul.rotation.z = Math.PI / 2;
      const cap = addCyl(g, 4.2, 4.2, 2.2, 33, 0, 0, 0xd8dee6, 18, 0.2, 0.94);
      cap.rotation.z = Math.PI / 2;
      const neg = addCyl(g, 8.0, 8.0, 0.9, -31.7, 0, 0, 0xd8dee6, 22, 0.22, 0.92);
      neg.rotation.z = Math.PI / 2;
      return fitGroupToSize(g, opts.size);
    }

    case "holder_18650": {
      // Rounded matte-black cradle populated with an emerald 18650 cell + metal spring contacts
      addRoundBox(g, 76, 3.2, 22, 0, -9, 0, 0x1b2028, 0.65, 0.06, 0.8);
      addRoundBox(g, 3.4, 20, 22, -36.3, 0, 0, 0x1b2028, 0.65, 0.06, 0.8);
      addRoundBox(g, 3.4, 20, 22, 36.3, 0, 0, 0x1b2028, 0.65, 0.06, 0.8);
      addRoundBox(g, 70, 12.5, 2.2, 0, -3.5, -10, 0x1b2028, 0.65, 0.06, 0.5);
      addRoundBox(g, 70, 12.5, 2.2, 0, -3.5, 10, 0x1b2028, 0.65, 0.06, 0.5);
      // Seated cell
      const cell = addCyl(g, 8.6, 8.6, 62, 0, 0.5, 0, 0x059669, 24, 0.3, 0.14);
      cell.rotation.z = Math.PI / 2;
      const posCap = addCyl(g, 3.9, 3.9, 2.0, 32, 0.5, 0, 0xd8dee6, 16, 0.2, 0.92);
      posCap.rotation.z = Math.PI / 2;
      const negCap = addCyl(g, 7.2, 7.2, 1.4, -31.5, 0.5, 0, 0xd8dee6, 18, 0.22, 0.92);
      negCap.rotation.z = Math.PI / 2;
      return fitGroupToSize(g, opts.size);
    }

    case "breadboard": {
      addRoundBox(g, 165, 9, 55, 0, 0, 0, 0xf1f5f9, 0.58, 0.02, 0.8);
      addBox(g, 158, 0.5, 1.2, 0, 4.6, -21, 0xdc2626, 0.45, 0.05);
      addBox(g, 158, 0.5, 1.2, 0, 4.6, -18, 0x2563eb, 0.45, 0.05);
      addBox(g, 158, 0.5, 1.2, 0, 4.6, 18, 0xdc2626, 0.45, 0.05);
      addBox(g, 158, 0.5, 1.2, 0, 4.6, 21, 0x2563eb, 0.45, 0.05);
      addBox(g, 160, 0.9, 3.4, 0, 4.4, 0, 0xdbe2ec, 0.68, 0.02);
      // Merged dark tie-point strips hinting at hole columns
      const strips: THREE.BufferGeometry[] = [];
      for (let i = -30; i <= 30; i += 2) {
        const s1 = new THREE.BoxGeometry(1.1, 0.35, 12.2);
        s1.translate(i * 2.54, 4.58, -9.2);
        const s2 = new THREE.BoxGeometry(1.1, 0.35, 12.2);
        s2.translate(i * 2.54, 4.58, 9.2);
        strips.push(s1, s2);
      }
      addMerged(g, strips, 0x475569, 0.85, 0.05);
      return fitGroupToSize(g, opts.size);
    }

    case "chassis_plate":
    case "plate": {
      addRoundBox(g, tw, th, td, 0, 0, 0, 0x334155, 0.42, 0.25, Math.min(3.5, Math.min(tw, td) * 0.04));
      return g;
    }

    case "standoff": {
      const r = Math.min(tw, td) / 2;
      addCyl(g, r, r, th, 0, 0, 0, 0xd4a938, 6, 0.26, 0.9);
      addCyl(g, r * 0.45, r * 0.45, th + 0.3, 0, 0, 0, 0x111827, 10, 0.8, 0.1);
      return g;
    }

    case "screw": {
      const r = Math.min(tw, td) / 2;
      addCyl(g, r * 1.1, r * 1.1, th * 0.28, 0, th * 0.36, 0, 0x9ca3af, 16, 0.22, 0.92);
      addCyl(g, r * 0.55, r * 0.55, th * 0.12, 0, th * 0.49, 0, 0x1e293b, 6, 0.7, 0.3);
      addCyl(g, r * 0.65, r * 0.65, th * 0.72, 0, -th * 0.14, 0, 0xd1d5db, 14, 0.24, 0.9);
      return g;
    }

    case "battery_box": {
      addRoundBox(g, tw, th, td, 0, 0, 0, 0x1e2430, 0.58, 0.08, Math.min(2.5, Math.min(tw, th, td) * 0.12));
      return g;
    }

    case "switch": {
      addRoundBox(g, tw, th * 0.6, td, 0, -th * 0.2, 0, 0x141820, 0.55, 0.1, 0.9);
      const rocker = addRoundBox(g, tw * 0.52, th * 0.44, td * 0.58, 0, th * 0.26, 0, 0xef4444, 0.32, 0.06, 0.7);
      rocker.rotation.z = 0.16;
      return g;
    }

    case "wing_plate": {
      addRoundBox(g, tw, th, td, 0, 0, 0, 0x1e2430, 0.34, 0.35, Math.min(1.5, th * 0.28));
      const endH = Math.max(th * 2.2, Math.min(td * 0.45, 18));
      addRoundBox(g, Math.max(2, tw * 0.028), endH, td, -tw / 2, endH * 0.18, 0, 0xdc2626, 0.35, 0.2, 0.6);
      addRoundBox(g, Math.max(2, tw * 0.028), endH, td, tw / 2, endH * 0.18, 0, 0xdc2626, 0.35, 0.2, 0.6);
      return fitGroupToSize(g, opts.size);
    }

    case "axle": {
      const r = Math.max(1, Math.min(th, td) / 2);
      const rod = addCyl(g, r, r, tw, 0, 0, 0, 0xcbd5e1, 18, 0.22, 0.9);
      rod.rotation.z = Math.PI / 2;
      return g;
    }

    case "shell_body": {
      const shape = new THREE.Shape();
      shape.moveTo(-0.5, -0.5);
      shape.lineTo(0.5, -0.5);
      shape.lineTo(0.45, -0.1);
      shape.lineTo(0.18, 0.42);
      shape.lineTo(-0.18, 0.5);
      shape.lineTo(-0.42, 0.08);
      shape.lineTo(-0.5, -0.15);
      shape.closePath();
      const geom = new THREE.ExtrudeGeometry(shape, {
        depth: 1,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.04,
        bevelSegments: 3,
      });
      geom.center();
      const mesh = new THREE.Mesh(geom, mat(0xdc2626, 0.28, 0.22));
      g.add(mesh);
      return fitGroupToSize(g, opts.size);
    }

    case "cylinder":
    case "tube": {
      addCyl(g, Math.min(tw, td) / 2, Math.min(tw, td) / 2, th, 0, 0, 0, 0x64748b, 28, 0.42, 0.32);
      return g;
    }

    case "sphere": {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(tw, th, td) / 2, 26, 20),
        mat(0x64748b, 0.42, 0.2)
      );
      g.add(mesh);
      return fitGroupToSize(g, opts.size);
    }

    case "wire":
    case "box":
    default: {
      addRoundBox(g, tw, th, td, 0, 0, 0, 0x64748b, 0.5, 0.2);
      return g;
    }
  }
}
