import * as THREE from "three";

export interface CadFactoryHelpers {
  fitGroupToSize: (group: THREE.Group, targetSize: [number, number, number]) => THREE.Group;
  mat: (color: number, roughness?: number, metalness?: number, opts?: Partial<THREE.MeshStandardMaterialParameters>) => THREE.MeshStandardMaterial;
  addBox: (parent: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, color: number, roughness?: number, metalness?: number) => THREE.Mesh;
  addCyl: (parent: THREE.Group, rt: number, rb: number, h: number, x: number, y: number, z: number, color: number, segs?: number, roughness?: number, metalness?: number) => THREE.Mesh;
}

/**
 * CAD-grade procedural 3D factories for the Drone/Multirotor & Robotics packs.
 * Returns null if `libraryKey` is not handled here.
 */
export function buildCadPackObject3D(
  libraryKey: string,
  size: [number, number, number],
  h: CadFactoryHelpers
): THREE.Group | null {
  const g = new THREE.Group();
  const [tw, th, td] = size;

  switch (libraryKey) {
    case "frame_x_quad": {
      const span = Math.max(tw, td);
      const armLen = span * 0.48;
      const armThick = Math.max(4, th * 0.14);
      const armW = Math.max(11, span * 0.075);
      const centerW = Math.max(38, span * 0.25);
      const centerD = Math.max(44, span * 0.30);
      const standoffH = Math.max(18, th - armThick * 2);

      // Bottom carbon plate
      h.addBox(g, centerW, armThick, centerD, 0, -th / 2 + armThick / 2, 0, 0x1e293b, 0.38, 0.35);
      // Top carbon plate
      h.addBox(g, centerW * 0.92, armThick * 0.7, centerD * 0.96, 0, -th / 2 + armThick + standoffH, 0, 0x1e293b, 0.38, 0.35);
      // 4 diagonal X arms + motor mount pads
      const angles = [45, 135, 225, 315];
      for (const deg of angles) {
        const rad = THREE.MathUtils.degToRad(deg);
        const arm = h.addBox(g, armLen, armThick, armW, Math.cos(rad) * (armLen * 0.5), -th / 2 + armThick / 2, Math.sin(rad) * (armLen * 0.5), 0x0f172a, 0.36, 0.4);
        arm.rotation.y = -rad;
        const padX = Math.cos(rad) * armLen;
        const padZ = Math.sin(rad) * armLen;
        h.addCyl(g, armW * 0.85, armW * 0.85, armThick, padX, -th / 2 + armThick / 2, padZ, 0x1e293b, 20, 0.36, 0.4);
        // Subtle anodized gold standoff accents at arm roots
        const sx = Math.cos(rad) * (centerW * 0.42);
        const sz = Math.sin(rad) * (centerD * 0.42);
        h.addCyl(g, 2.5, 2.5, standoffH, sx, -th / 2 + armThick + standoffH / 2, sz, 0xd4af37, 8, 0.28, 0.85);
      }
      // Corner stack screws on center plate
      for (const sx of [-15.25, 15.25]) {
        for (const sz of [-15.25, 15.25]) {
          h.addCyl(g, 1.5, 1.5, standoffH * 0.8, sx, -th / 2 + armThick + standoffH * 0.4, sz, 0x94a3b8, 8, 0.25, 0.9);
        }
      }
      return h.fitGroupToSize(g, size);
    }

    case "frame_arm": {
      h.addBox(g, tw * 0.86, th, td, 0, 0, 0, 0x111827, 0.36, 0.42);
      h.addCyl(g, td * 0.72, td * 0.72, th, tw * 0.43, 0, 0, 0x1e293b, 20, 0.36, 0.42);
      return h.fitGroupToSize(g, size);
    }

    case "canopy": {
      const shape = new THREE.Shape();
      shape.moveTo(-0.5, -0.5);
      shape.lineTo(0.5, -0.5);
      shape.lineTo(0.35, 0.15);
      shape.lineTo(0.1, 0.5);
      shape.lineTo(-0.2, 0.45);
      shape.lineTo(-0.46, 0.0);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 2 });
      geo.center();
      g.add(new THREE.Mesh(geo, h.mat(0xdc2626, 0.35, 0.2)));
      return h.fitGroupToSize(g, size);
    }

    case "motor_brushless": {
      const r = Math.min(tw, td) / 2;
      // Anodized mounting base
      h.addCyl(g, r * 0.96, r * 0.96, th * 0.14, 0, -th * 0.43, 0, 0x1e293b, 24, 0.28, 0.85);
      // Exposed copper stator windings
      h.addCyl(g, r * 0.78, r * 0.78, th * 0.24, 0, -th * 0.24, 0, 0xb45309, 20, 0.38, 0.75);
      // Outer aluminum bell with cooling vents look
      h.addCyl(g, r, r * 0.98, th * 0.42, 0, th * 0.08, 0, 0x3b82f6, 24, 0.24, 0.88);
      // Top bell chamfer ring
      h.addCyl(g, r * 0.82, r * 0.96, th * 0.08, 0, th * 0.32, 0, 0x1e293b, 24, 0.28, 0.85);
      // Steel prop shaft
      h.addCyl(g, r * 0.18, r * 0.18, th * 0.26, 0, th * 0.43, 0, 0xe2e8f0, 14, 0.18, 0.95);
      return h.fitGroupToSize(g, size);
    }

    case "motor_coreless_8520": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th * 0.84, 0, -th * 0.08, 0, 0xd1d5db, 20, 0.25, 0.9);
      h.addCyl(g, r * 0.92, r * 0.92, th * 0.08, 0, -th * 0.48, 0, 0x1d4ed8, 18, 0.5, 0.1);
      h.addCyl(g, r * 0.12, r * 0.12, th * 0.22, 0, th * 0.44, 0, 0xe5e7eb, 10, 0.2, 0.95);
      return h.fitGroupToSize(g, size);
    }

    case "propeller": {
      const propR = Math.max(tw, td) / 2;
      const hubR = Math.max(3.5, propR * 0.1);
      const bladeH = Math.max(1.5, th * 0.3);
      // Hub
      h.addCyl(g, hubR * 0.88, hubR, th * 0.85, 0, 0, 0, 0x0f172a, 18, 0.42, 0.15);
      // 3 swept blades with pitch angle
      const blades = 3;
      const pitchRad = 0.22;
      for (let i = 0; i < blades; i++) {
        const ang = (i * Math.PI * 2) / blades;
        const holder = new THREE.Group();
        holder.rotation.y = ang;
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(propR * 0.92, bladeH, propR * 0.18),
          h.mat(0xf59e0b, 0.32, 0.1)
        );
        blade.position.set(propR * 0.5, 0, 0);
        blade.rotation.x = pitchRad;
        holder.add(blade);
        g.add(holder);
      }
      return h.fitGroupToSize(g, size);
    }

    case "esc_4in1":
    case "flight_controller_board":
    case "pdb": {
      const pcbColor =
        libraryKey === "flight_controller_board"
          ? 0x0f172a
          : libraryKey === "esc_4in1"
            ? 0x15803d
            : 0x1d4ed8;
      // Main FR4 PCB
      h.addBox(g, tw, th * 0.38, td, 0, -th * 0.2, 0, pcbColor, 0.5, 0.15);
      // Central MCU / ASIC chip
      h.addBox(g, tw * 0.26, th * 0.26, td * 0.26, 0, th * 0.08, 0, 0x111827, 0.35, 0.3);
      if (libraryKey === "flight_controller_board") {
        // USB-C port on back edge
        h.addBox(g, tw * 0.24, th * 0.38, td * 0.18, 0, th * 0.12, -td * 0.42, 0xcbd5e1, 0.22, 0.9);
      }
      if (libraryKey === "esc_4in1") {
        // 4 MOSFET banks
        for (const sx of [-0.28, 0.28]) {
          for (const sz of [-0.28, 0.28]) {
            h.addBox(g, tw * 0.18, th * 0.24, td * 0.18, sx * tw, th * 0.05, sz * td, 0x1f2937, 0.38, 0.35);
          }
        }
      }
      // Gold corner solder pads / mounting rings
      for (const sx of [-0.4, 0.4]) {
        for (const sz of [-0.4, 0.4]) {
          h.addCyl(g, tw * 0.06, tw * 0.06, th * 0.42, sx * tw, -th * 0.18, sz * td, 0xeab308, 12, 0.3, 0.85);
        }
      }
      return h.fitGroupToSize(g, size);
    }

    case "esc_single": {
      h.addBox(g, tw, th, td, 0, 0, 0, 0x111827, 0.55, 0.1);
      h.addBox(g, tw * 0.82, th * 0.3, td * 0.72, 0, th * 0.4, 0, 0xd4af37, 0.3, 0.85);
      return h.fitGroupToSize(g, size);
    }

    case "battery_lipo": {
      // Main foil pack
      h.addBox(g, tw, th, td, 0, 0, 0, 0x1e293b, 0.42, 0.15);
      // Yellow insulation wrap band
      h.addBox(g, tw * 0.78, th * 1.02, td * 1.02, -tw * 0.04, 0, 0, 0xf59e0b, 0.4, 0.05);
      // Positive/negative silicone lead stubs
      h.addCyl(g, 2.2, 2.2, tw * 0.18, tw * 0.54, th * 0.15, td * 0.18, 0xdc2626, 10, 0.55, 0.05).rotation.z = Math.PI / 2;
      h.addCyl(g, 2.2, 2.2, tw * 0.18, tw * 0.54, th * 0.15, -td * 0.18, 0x0f172a, 10, 0.55, 0.05).rotation.z = Math.PI / 2;
      return h.fitGroupToSize(g, size);
    }

    case "xt60": {
      h.addBox(g, tw * 0.9, th, td, 0, 0, 0, 0xfacc15, 0.45, 0.05);
      h.addCyl(g, td * 0.25, td * 0.25, tw * 0.4, tw * 0.4, 0, -td * 0.2, 0xd4af37, 12, 0.25, 0.9).rotation.z = Math.PI / 2;
      h.addCyl(g, td * 0.25, td * 0.25, tw * 0.4, tw * 0.4, 0, td * 0.2, 0xd4af37, 12, 0.25, 0.9).rotation.z = Math.PI / 2;
      return h.fitGroupToSize(g, size);
    }

    case "battery_strap": {
      const bandT = Math.max(1.5, th * 0.08);
      h.addBox(g, tw, bandT, td, 0, th / 2 - bandT / 2, 0, 0x111827, 0.85, 0.02);
      h.addBox(g, tw, bandT, td, 0, -th / 2 + bandT / 2, 0, 0x111827, 0.85, 0.02);
      h.addBox(g, bandT, th, td, -tw / 2 + bandT / 2, 0, 0, 0x111827, 0.85, 0.02);
      h.addBox(g, bandT, th, td, tw / 2 - bandT / 2, 0, 0, 0x111827, 0.85, 0.02);
      return h.fitGroupToSize(g, size);
    }

    case "fpv_camera": {
      h.addBox(g, tw, th, td * 0.58, 0, 0, -td * 0.21, 0x1e293b, 0.4, 0.3);
      const lens = h.addCyl(g, Math.min(tw, th) * 0.36, Math.min(tw, th) * 0.42, td * 0.48, 0, 0, td * 0.26, 0x0f172a, 20, 0.25, 0.6);
      lens.rotation.x = Math.PI / 2;
      const glass = h.addCyl(g, Math.min(tw, th) * 0.24, Math.min(tw, th) * 0.24, td * 0.06, 0, 0, td * 0.49, 0x38bdf8, 18, 0.08, 0.9);
      glass.rotation.x = Math.PI / 2;
      return h.fitGroupToSize(g, size);
    }

    case "vtx": {
      h.addBox(g, tw, th * 0.5, td, 0, -th * 0.2, 0, 0x0f172a, 0.45, 0.2);
      h.addBox(g, tw * 0.78, th * 0.45, td * 0.78, 0, th * 0.2, 0, 0x94a3b8, 0.25, 0.88);
      return h.fitGroupToSize(g, size);
    }

    case "receiver": {
      h.addBox(g, tw, th, td, 0, 0, 0, 0x1e3a8a, 0.5, 0.15);
      h.addBox(g, tw * 0.35, th * 0.6, td * 0.35, 0, th * 0.4, 0, 0x111827, 0.4, 0.3);
      return h.fitGroupToSize(g, size);
    }

    case "antenna": {
      h.addCyl(g, tw * 0.18, tw * 0.18, th * 0.72, 0, -th * 0.14, 0, 0x1e293b, 12, 0.45, 0.3);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(Math.min(tw, td) * 0.45, 16, 12), h.mat(0xdc2626, 0.35, 0.1));
      cap.position.set(0, th * 0.32, 0);
      g.add(cap);
      return h.fitGroupToSize(g, size);
    }

    case "gps_module": {
      h.addBox(g, tw, th * 0.45, td, 0, -th * 0.26, 0, 0x111827, 0.5, 0.1);
      h.addBox(g, tw * 0.8, th * 0.5, td * 0.8, 0, th * 0.22, 0, 0xe2e8f0, 0.3, 0.15);
      return h.fitGroupToSize(g, size);
    }

    case "buzzer": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th, 0, 0, 0, 0x111827, 20, 0.5, 0.1);
      h.addCyl(g, r * 0.28, r * 0.28, th * 0.15, 0, th * 0.48, 0, 0xd4af37, 12, 0.25, 0.85);
      return h.fitGroupToSize(g, size);
    }

    case "led_strip": {
      h.addBox(g, tw, th * 0.65, td, 0, -th * 0.15, 0, 0x0f172a, 0.5, 0.1);
      for (const sx of [-0.35, -0.12, 0.12, 0.35]) {
        h.addBox(g, tw * 0.14, th * 0.45, td * 0.55, sx * tw, th * 0.28, 0, 0x22d3ee, 0.2, 0.1);
      }
      return h.fitGroupToSize(g, size);
    }

    case "landing_gear": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r * 0.72, r, th, 0, 0, 0, 0x1e293b, 16, 0.8, 0.05);
      return h.fitGroupToSize(g, size);
    }

    case "chassis_plate_acrylic": {
      const m = h.mat(0x93c5fd, 0.15, 0.05, { transparent: true, opacity: 0.68 });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), m);
      g.add(plate);
      return g;
    }

    case "caster_ball": {
      h.addBox(g, tw, th * 0.42, td, 0, th * 0.28, 0, 0x94a3b8, 0.3, 0.85);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(Math.min(tw, td) * 0.42, 18, 14), h.mat(0xe2e8f0, 0.18, 0.92));
      ball.position.set(0, -th * 0.12, 0);
      g.add(ball);
      return h.fitGroupToSize(g, size);
    }

    case "servo_horn": {
      h.addBox(g, tw * 0.82, th, td * 0.75, 0, 0, 0, 0xf8fafc, 0.4, 0.05);
      h.addCyl(g, td * 0.5, td * 0.5, th, -tw * 0.38, 0, 0, 0xf8fafc, 16, 0.4, 0.05);
      return h.fitGroupToSize(g, size);
    }

    case "arm_link": {
      h.addBox(g, tw * 0.8, th, td, 0, 0, 0, 0x64748b, 0.32, 0.72);
      h.addCyl(g, td * 0.52, td * 0.52, th, -tw * 0.4, 0, 0, 0x475569, 16, 0.3, 0.8);
      h.addCyl(g, td * 0.52, td * 0.52, th, tw * 0.4, 0, 0, 0x475569, 16, 0.3, 0.8);
      return h.fitGroupToSize(g, size);
    }

    case "gripper": {
      h.addBox(g, tw * 0.85, th * 0.7, td * 0.38, 0, 0, -td * 0.3, 0x334155, 0.4, 0.5);
      h.addBox(g, tw * 0.18, th * 0.85, td * 0.65, -tw * 0.34, 0, td * 0.16, 0xe2e8f0, 0.3, 0.8);
      h.addBox(g, tw * 0.18, th * 0.85, td * 0.65, tw * 0.34, 0, td * 0.16, 0xe2e8f0, 0.3, 0.8);
      return h.fitGroupToSize(g, size);
    }

    case "bearing": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th, 0, 0, 0, 0xcbd5e1, 24, 0.18, 0.94);
      h.addCyl(g, r * 0.56, r * 0.56, th * 1.04, 0, 0, 0, 0x1e293b, 20, 0.45, 0.3);
      return h.fitGroupToSize(g, size);
    }

    case "gear": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r * 0.84, r * 0.84, th, 0, 0, 0, 0x64748b, 24, 0.35, 0.72);
      const teeth = 12;
      for (let i = 0; i < teeth; i++) {
        const ang = (i * Math.PI * 2) / teeth;
        const tooth = h.addBox(g, r * 0.24, th, r * 0.16, Math.cos(ang) * r * 0.9, 0, Math.sin(ang) * r * 0.9, 0x64748b, 0.35, 0.72);
        tooth.rotation.y = -ang;
      }
      return h.fitGroupToSize(g, size);
    }

    case "pulley": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th * 0.2, 0, th * 0.4, 0, 0xcbd5e1, 24, 0.25, 0.88);
      h.addCyl(g, r * 0.78, r * 0.78, th * 0.6, 0, 0, 0, 0x94a3b8, 24, 0.3, 0.85);
      h.addCyl(g, r, r, th * 0.2, 0, -th * 0.4, 0, 0xcbd5e1, 24, 0.25, 0.88);
      return h.fitGroupToSize(g, size);
    }

    case "timing_belt": {
      h.addBox(g, tw, th, td * 0.18, 0, 0, -td * 0.41, 0x111827, 0.85, 0.02);
      h.addBox(g, tw, th, td * 0.18, 0, 0, td * 0.41, 0x111827, 0.85, 0.02);
      return h.fitGroupToSize(g, size);
    }

    case "bracket_L": {
      const t = Math.max(2, Math.min(tw, th) * 0.16);
      h.addBox(g, tw, t, td, 0, -th / 2 + t / 2, 0, 0x94a3b8, 0.3, 0.85);
      h.addBox(g, t, th, td, -tw / 2 + t / 2, 0, 0, 0x94a3b8, 0.3, 0.85);
      return h.fitGroupToSize(g, size);
    }

    case "screw_M3": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th * 0.28, 0, th * 0.36, 0, 0x94a3b8, 14, 0.22, 0.92);
      h.addCyl(g, r * 0.56, r * 0.56, th * 0.72, 0, -th * 0.14, 0, 0xcbd5e1, 12, 0.28, 0.9);
      return h.fitGroupToSize(g, size);
    }

    case "nut": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th, 0, 0, 0, 0xcbd5e1, 6, 0.22, 0.92);
      return h.fitGroupToSize(g, size);
    }

    case "washer": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th, 0, 0, 0, 0xcbd5e1, 20, 0.2, 0.92);
      return h.fitGroupToSize(g, size);
    }

    default:
      return null;
  }
}
