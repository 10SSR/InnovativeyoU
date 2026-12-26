import * as THREE from "three";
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

function addBox(parent: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, color: number, roughness = 0.5, metalness = 0.15) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color, roughness, metalness));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function addCyl(parent: THREE.Group, rt: number, rb: number, h: number, x: number, y: number, z: number, color: number, segs = 20, roughness = 0.4, metalness = 0.2) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, segs), mat(color, roughness, metalness));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/**
 * Recognizable, lightweight Three.js geometry factories for all Studio parts.
 * Coordinates: X right, Y up, Z toward viewer, millimetres.
 */
export function buildPartObject3D(libraryKey: string, opts: Factory3DOptions): THREE.Group {
  const g = new THREE.Group();
  const [tw, th, td] = opts.size;

  const cadPart = buildCadPackObject3D(libraryKey, opts.size, {
    fitGroupToSize,
    mat,
    addBox,
    addCyl,
  });
  if (cadPart) return cadPart;

  switch (libraryKey) {
    case "arduino_uno": {
      addBox(g, 68.6, 2, 53.4, 0, -4, 0, 0x0b7285, 0.55, 0.1);
      addBox(g, 16, 11, 12, -26, 2.5, -10, 0xcbd5e1, 0.25, 0.85); // USB-B
      addBox(g, 14, 11, 9, -27, 2.5, 16, 0x1e293b, 0.6, 0.1); // DC jack
      addBox(g, 36, 4, 9, 4, -1, 0, 0x111827, 0.45, 0.2); // ATmega328P DIP
      addBox(g, 48, 8.5, 2.5, 6, 1.2, -24, 0x111827, 0.6, 0.1); // Digital headers
      addBox(g, 38, 8.5, 2.5, 10, 1.2, 24, 0x111827, 0.6, 0.1); // Analog headers
      return fitGroupToSize(g, opts.size);
    }
    case "arduino_nano": {
      addBox(g, 45, 1.8, 18, 0, 0, 0, 0x0e7490, 0.5, 0.1);
      addBox(g, 9, 4, 7.5, -20, 2.5, 0, 0xd1d5db, 0.25, 0.85); // Mini USB
      addBox(g, 7, 1.4, 7, 2, 1.4, 0, 0x111827, 0.4, 0.2);
      addBox(g, 38, 6, 2, 0, -3.5, -7.5, 0x334155, 0.4, 0.5);
      addBox(g, 38, 6, 2, 0, -3.5, 7.5, 0x334155, 0.4, 0.5);
      return fitGroupToSize(g, opts.size);
    }
    case "esp32_devkit": {
      addBox(g, 51.5, 1.8, 28.3, 0, -2, 0, 0x1f2937, 0.55, 0.1);
      addBox(g, 18, 3.2, 16, 4, 0.5, 0, 0xd1d5db, 0.25, 0.9); // RF shield
      addBox(g, 6, 2.5, 8, -24, 0.2, 0, 0xcbd5e1, 0.25, 0.85); // Micro USB
      addBox(g, 42, 6, 2.2, 0, -5.5, -12.5, 0x111827, 0.5, 0.2);
      addBox(g, 42, 6, 2.2, 0, -5.5, 12.5, 0x111827, 0.5, 0.2);
      return fitGroupToSize(g, opts.size);
    }
    case "raspberry_pi_pico": {
      addBox(g, 51, 1.6, 21, 0, -0.8, 0, 0x15803d, 0.55, 0.1);
      addBox(g, 7.5, 2.6, 5.8, -22, 1.2, 0, 0xd1d5db, 0.25, 0.85);
      addBox(g, 7, 1.1, 7, 2, 0.6, 0, 0x111827, 0.4, 0.2);
      addBox(g, 46, 2, 2, 0, 0.6, -9, 0xeab308, 0.35, 0.85);
      addBox(g, 46, 2, 2, 0, 0.6, 9, 0xeab308, 0.35, 0.85);
      return fitGroupToSize(g, opts.size);
    }
    case "hc_sr04": {
      addBox(g, 45, 20, 2, 0, 0, -5, 0x1d4ed8, 0.5, 0.1);
      const tL = addCyl(g, 8, 8, 12, -13, 0, 1.5, 0xd1d5db, 24, 0.28, 0.85);
      tL.rotation.x = Math.PI / 2;
      const tR = addCyl(g, 8, 8, 12, 13, 0, 1.5, 0xd1d5db, 24, 0.28, 0.85);
      tR.rotation.x = Math.PI / 2;
      addBox(g, 10, 2.5, 6, 0, -11, -4, 0x111827, 0.5, 0.2);
      return fitGroupToSize(g, opts.size);
    }
    case "ir_obstacle": {
      addBox(g, 32, 1.8, 14, 0, 0, 0, 0x1e3a8a, 0.5, 0.1);
      const e1 = addCyl(g, 2.5, 2.5, 9, -18, 1, -3.5, 0x111827, 16, 0.2, 0.1);
      e1.rotation.z = Math.PI / 2;
      const e2 = addCyl(g, 2.5, 2.5, 9, -18, 1, 3.5, 0xbfdbfe, 16, 0.2, 0.1);
      e2.rotation.z = Math.PI / 2;
      addBox(g, 7, 5, 7, 2, 3.2, 0, 0x2563eb, 0.5, 0.1); // Potentiometer
      return fitGroupToSize(g, opts.size);
    }
    case "mpu6050": {
      addBox(g, 21, 1.6, 16, 0, 0, 0, 0x1d4ed8, 0.5, 0.1);
      addBox(g, 4, 1.2, 4, 0, 1.3, 0, 0x111827, 0.4, 0.2);
      addBox(g, 18, 4, 2, 0, -2.5, -6, 0xeab308, 0.35, 0.85);
      return fitGroupToSize(g, opts.size);
    }
    case "l298n": {
      addBox(g, 43, 2, 43, 0, -10, 0, 0xb91c1c, 0.5, 0.1);
      addBox(g, 24, 22, 14, 0, 2, -6, 0x111827, 0.3, 0.85); // Heatsink core
      for (const fx of [-9, -3, 3, 9]) {
        addBox(g, 2, 22, 18, fx, 2, -6, 0x1f2937, 0.3, 0.85);
      }
      addBox(g, 8, 10, 14, -17, -4, 4, 0x2563eb, 0.5, 0.1);
      addBox(g, 8, 10, 14, 17, -4, 4, 0x2563eb, 0.5, 0.1);
      addBox(g, 18, 9, 10, 0, -4.5, 16, 0x2563eb, 0.5, 0.1);
      return fitGroupToSize(g, opts.size);
    }
    case "sg90_servo": {
      addBox(g, 23, 22, 12.2, 0, -2, 0, 0x2563eb, 0.4, 0.05);
      addBox(g, 32, 2.5, 12.2, 0, 4, 0, 0x2563eb, 0.4, 0.05); // Ears
      addCyl(g, 5.5, 5.5, 5, 6, 11, 0, 0x2563eb, 18, 0.4, 0.05);
      addBox(g, 18, 2, 5, 11, 14.5, 0, 0xf8fafc, 0.4, 0.05); // Horn
      return fitGroupToSize(g, opts.size);
    }
    case "n20_motor": {
      addBox(g, 10, 10, 12, 5, 0, 0, 0xd4af37, 0.3, 0.85); // Gearbox
      const barrel = addCyl(g, 5.8, 5.8, 15, -8.5, 0, 0, 0x9ca3af, 18, 0.3, 0.85);
      barrel.rotation.z = Math.PI / 2;
      const shaft = addCyl(g, 1.5, 1.5, 9, 15.5, 0, 0, 0xe5e7eb, 12, 0.2, 0.9);
      shaft.rotation.z = Math.PI / 2;
      return fitGroupToSize(g, opts.size);
    }
    case "wheel": {
      const tire = addCyl(g, 32, 32, 26, 0, 0, 0, 0x111827, 32, 0.85, 0.05);
      tire.rotation.z = Math.PI / 2;
      const rim = addCyl(g, 21, 21, 27, 0, 0, 0, 0xfacc15, 24, 0.4, 0.1);
      rim.rotation.z = Math.PI / 2;
      const hub = addCyl(g, 6, 6, 28.5, 0, 0, 0, 0x374151, 16, 0.4, 0.2);
      hub.rotation.z = Math.PI / 2;
      return fitGroupToSize(g, opts.size);
    }
    case "cell_18650": {
      const body = addCyl(g, 9, 9, 65, 0, 0, 0, 0x059669, 24, 0.35, 0.2);
      body.rotation.z = Math.PI / 2;
      const cap = addCyl(g, 4, 4, 2, 33, 0, 0, 0xd1d5db, 16, 0.25, 0.9);
      cap.rotation.z = Math.PI / 2;
      return fitGroupToSize(g, opts.size);
    }
    case "holder_18650": {
      addBox(g, 76, 3, 22, 0, -9, 0, 0x1f2937, 0.7, 0.05);
      addBox(g, 3, 20, 22, -36.5, 0, 0, 0x1f2937, 0.7, 0.05);
      addBox(g, 3, 20, 22, 36.5, 0, 0, 0x1f2937, 0.7, 0.05);
      addBox(g, 70, 14, 2, 0, -3, -10, 0x1f2937, 0.7, 0.05);
      addBox(g, 70, 14, 2, 0, -3, 10, 0x1f2937, 0.7, 0.05);
      return fitGroupToSize(g, opts.size);
    }
    case "breadboard": {
      addBox(g, 165, 9, 55, 0, 0, 0, 0xf8fafc, 0.65, 0.02);
      addBox(g, 158, 0.6, 1.2, 0, 4.6, -21, 0xdc2626, 0.5, 0.05);
      addBox(g, 158, 0.6, 1.2, 0, 4.6, -18, 0x2563eb, 0.5, 0.05);
      addBox(g, 158, 0.6, 1.2, 0, 4.6, 18, 0xdc2626, 0.5, 0.05);
      addBox(g, 158, 0.6, 1.2, 0, 4.6, 21, 0x2563eb, 0.5, 0.05);
      addBox(g, 160, 0.8, 3.2, 0, 4.4, 0, 0xe2e8f0, 0.7, 0.02);
      return fitGroupToSize(g, opts.size);
    }
    case "chassis_plate":
    case "plate": {
      addBox(g, tw, th, td, 0, 0, 0, 0x334155, 0.35, 0.25);
      return g;
    }
    case "standoff": {
      addCyl(g, Math.min(tw, td) / 2, Math.min(tw, td) / 2, th, 0, 0, 0, 0xd4af37, 6, 0.3, 0.85);
      return g;
    }
    case "screw": {
      addCyl(g, Math.min(tw, td) * 0.6, Math.min(tw, td) * 0.6, th * 0.25, 0, th * 0.375, 0, 0x9ca3af, 12, 0.25, 0.9);
      addCyl(g, Math.min(tw, td) * 0.35, Math.min(tw, td) * 0.35, th * 0.75, 0, -th * 0.125, 0, 0xd1d5db, 12, 0.25, 0.9);
      return g;
    }
    case "battery_box": {
      addBox(g, tw, th, td, 0, 0, 0, 0x1e293b, 0.65, 0.05);
      return g;
    }
    case "switch": {
      addBox(g, tw, th * 0.6, td, 0, -th * 0.2, 0, 0x111827, 0.6, 0.1);
      addBox(g, tw * 0.45, th * 0.4, td * 0.5, 0, th * 0.3, 0, 0xef4444, 0.4, 0.05);
      return g;
    }
    case "wing_plate": {
      const wing = addBox(g, tw, th, td, 0, 0, 0, 0x1e293b, 0.35, 0.35);
      wing.position.set(0, 0, 0);
      const endH = Math.max(th * 2.2, Math.min(td * 0.45, 18));
      addBox(g, Math.max(2, tw * 0.025), endH, td, -tw / 2, endH * 0.18, 0, 0xdc2626, 0.4, 0.2);
      addBox(g, Math.max(2, tw * 0.025), endH, td, tw / 2, endH * 0.18, 0, 0xdc2626, 0.4, 0.2);
      return fitGroupToSize(g, opts.size);
    }
    case "axle": {
      const r = Math.max(1, Math.min(th, td) / 2);
      const rod = addCyl(g, r, r, tw, 0, 0, 0, 0x94a3b8, 16, 0.25, 0.85);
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
        bevelThickness: 0.04,
        bevelSize: 0.03,
        bevelSegments: 2,
      });
      geom.center();
      const mesh = new THREE.Mesh(geom, mat(0xdc2626, 0.3, 0.25));
      g.add(mesh);
      return fitGroupToSize(g, opts.size);
    }
    case "cylinder":
    case "tube": {
      addCyl(g, Math.min(tw, td) / 2, Math.min(tw, td) / 2, th, 0, 0, 0, 0x64748b, 24, 0.45, 0.3);
      return g;
    }
    case "sphere": {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(tw, th, td) / 2, 24, 18),
        mat(0x64748b, 0.45, 0.2)
      );
      g.add(mesh);
      return fitGroupToSize(g, opts.size);
    }
    case "wire":
    case "box":
    default: {
      addBox(g, tw, th, td, 0, 0, 0, 0x64748b, 0.5, 0.2);
      return g;
    }
  }
}
