import * as THREE from "three";

export interface CadFactoryHelpers {
  fitGroupToSize: (group: THREE.Group, targetSize: [number, number, number]) => THREE.Group;
  mat: (
    color: number,
    roughness?: number,
    metalness?: number,
    opts?: Partial<THREE.MeshStandardMaterialParameters>
  ) => THREE.MeshStandardMaterial;
  addBox: (
    parent: THREE.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: number,
    roughness?: number,
    metalness?: number
  ) => THREE.Mesh;
  addRoundBox: (
    parent: THREE.Group,
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    color: number,
    roughness?: number,
    metalness?: number,
    radius?: number
  ) => THREE.Mesh;
  addCyl: (
    parent: THREE.Group,
    rt: number,
    rb: number,
    h: number,
    x: number,
    y: number,
    z: number,
    color: number,
    segs?: number,
    roughness?: number,
    metalness?: number
  ) => THREE.Mesh;
  addMerged: (
    parent: THREE.Group,
    geos: THREE.BufferGeometry[],
    color: number,
    roughness?: number,
    metalness?: number
  ) => void;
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
      const centerD = Math.max(44, span * 0.3);
      const standoffH = Math.max(18, th - armThick * 2);

      // Chamfered bottom & top carbon plates
      h.addRoundBox(
        g,
        centerW,
        armThick,
        centerD,
        0,
        -th / 2 + armThick / 2,
        0,
        0x1b212b,
        0.36,
        0.32,
        Math.min(4, centerW * 0.08)
      );
      h.addRoundBox(
        g,
        centerW * 0.92,
        armThick * 0.72,
        centerD * 0.96,
        0,
        -th / 2 + armThick + standoffH,
        0,
        0x1b212b,
        0.36,
        0.32,
        Math.min(4, centerW * 0.08)
      );

      const angles = [45, 135, 225, 315];
      const standoffs: THREE.BufferGeometry[] = [];
      const screws: THREE.BufferGeometry[] = [];

      for (const deg of angles) {
        const rad = THREE.MathUtils.degToRad(deg);
        const arm = h.addRoundBox(
          g,
          armLen,
          armThick,
          armW,
          Math.cos(rad) * (armLen * 0.5),
          -th / 2 + armThick / 2,
          Math.sin(rad) * (armLen * 0.5),
          0x12161d,
          0.36,
          0.35,
          Math.min(2, armThick * 0.3)
        );
        arm.rotation.y = -rad;

        const padX = Math.cos(rad) * armLen;
        const padZ = Math.sin(rad) * armLen;
        h.addCyl(g, armW * 0.88, armW * 0.88, armThick, padX, -th / 2 + armThick / 2, padZ, 0x1e2530, 24, 0.36, 0.36);

        // Anodized gold hex standoff at each arm root (merged)
        const sx = Math.cos(rad) * (centerW * 0.42);
        const sz = Math.sin(rad) * (centerD * 0.42);
        const st = new THREE.CylinderGeometry(2.6, 2.6, standoffH, 6);
        st.translate(sx, -th / 2 + armThick + standoffH / 2, sz);
        standoffs.push(st);
      }
      for (const sx of [-15.25, 15.25]) {
        for (const sz of [-15.25, 15.25]) {
          const sc = new THREE.CylinderGeometry(1.7, 1.7, standoffH * 0.88, 10);
          sc.translate(sx, -th / 2 + armThick + standoffH * 0.44, sz);
          screws.push(sc);
        }
      }
      h.addMerged(g, standoffs, 0xd4a938, 0.24, 0.92);
      h.addMerged(g, screws, 0xcbd5e1, 0.22, 0.92);
      return h.fitGroupToSize(g, size);
    }

    case "frame_arm": {
      h.addRoundBox(g, tw * 0.86, th, td, 0, 0, 0, 0x141820, 0.36, 0.38, Math.min(2, th * 0.3));
      h.addCyl(g, td * 0.72, td * 0.72, th, tw * 0.43, 0, 0, 0x1e2530, 22, 0.36, 0.38);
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
      const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 1,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.06,
        bevelSegments: 3,
      });
      geo.center();
      g.add(new THREE.Mesh(geo, h.mat(0xdc2626, 0.28, 0.2)));
      return h.fitGroupToSize(g, size);
    }

    case "motor_brushless": {
      const r = Math.min(tw, td) / 2;
      // Dark anodized base plate
      h.addCyl(g, r * 0.96, r * 0.96, th * 0.13, 0, -th * 0.435, 0, 0x1e2430, 28, 0.26, 0.88);
      // Exposed copper stator coils
      h.addCyl(g, r * 0.78, r * 0.78, th * 0.24, 0, -th * 0.24, 0, 0xb45309, 24, 0.34, 0.82);
      // Anodized blue bell with dark cooling rib accents (merged)
      h.addCyl(g, r, r * 0.97, th * 0.42, 0, th * 0.08, 0, 0x2563eb, 28, 0.22, 0.9);
      const slots: THREE.BufferGeometry[] = [];
      for (let i = 0; i < 6; i++) {
        const ang = (i * Math.PI * 2) / 6;
        const sl = new THREE.BoxGeometry(r * 0.14, th * 0.26, r * 0.42);
        sl.rotateY(-ang);
        sl.translate(Math.cos(ang) * r * 0.94, th * 0.08, Math.sin(ang) * r * 0.94);
        slots.push(sl);
      }
      h.addMerged(g, slots, 0x0f172a, 0.55, 0.35);
      // Chamfered top ring + silver prop shaft + conical anodized spinner nut
      h.addCyl(g, r * 0.78, r * 0.95, th * 0.09, 0, th * 0.32, 0, 0x1e2430, 28, 0.26, 0.88);
      h.addCyl(g, r * 0.16, r * 0.16, th * 0.18, 0, th * 0.4, 0, 0xe2e8f0, 14, 0.18, 0.95);
      h.addCyl(g, r * 0.08, r * 0.28, th * 0.14, 0, th * 0.49, 0, 0x3b82f6, 16, 0.22, 0.92);
      return h.fitGroupToSize(g, size);
    }

    case "motor_coreless_8520": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th * 0.84, 0, -th * 0.08, 0, 0xd4dbe4, 24, 0.22, 0.92);
      h.addCyl(g, r * 0.92, r * 0.92, th * 0.08, 0, -th * 0.48, 0, 0x1d4ed8, 20, 0.48, 0.1);
      h.addCyl(g, r * 0.12, r * 0.12, th * 0.22, 0, th * 0.44, 0, 0xe5e7eb, 12, 0.2, 0.95);
      return h.fitGroupToSize(g, size);
    }

    case "propeller": {
      const targetR = Math.max(tw, td) / 2;
      const hubR = Math.max(3.5, targetR * 0.11);
      const bladeH = Math.max(1.2, th * 0.24);

      // Sleek domed center hub strictly locked at rotational axis (0, y, 0)
      h.addCyl(g, hubR * 0.78, hubR, th * 0.78, 0, -th * 0.05, 0, 0x141820, 20, 0.34, 0.2);

      // Tapered swept aerodynamic blade airfoil shape (3 blades at 0°/120°/240° around exact pivot 0,0)
      const bladeShape = new THREE.Shape();
      bladeShape.moveTo(hubR * 0.45, -targetR * 0.05);
      bladeShape.quadraticCurveTo(targetR * 0.42, -targetR * 0.135, targetR * 0.94, -targetR * 0.045);
      bladeShape.quadraticCurveTo(targetR * 0.99, 0.0, targetR * 0.94, targetR * 0.055);
      bladeShape.quadraticCurveTo(targetR * 0.46, targetR * 0.11, hubR * 0.45, targetR * 0.05);
      bladeShape.closePath();

      const blades = 3;
      const bladeGeos: THREE.BufferGeometry[] = [];
      for (let i = 0; i < blades; i++) {
        const ang = (i * Math.PI * 2) / blades;
        const bg = new THREE.ExtrudeGeometry(bladeShape, {
          depth: bladeH,
          bevelEnabled: true,
          bevelThickness: bladeH * 0.18,
          bevelSize: Math.max(0.2, targetR * 0.008),
          bevelSegments: 2,
        });
        // Center thickness around chord midline BEFORE pitching so blades stay balanced at hub
        bg.translate(0, 0, -bladeH / 2);
        bg.rotateX(Math.PI / 2 + 0.18);
        bg.rotateY(ang);
        bladeGeos.push(bg);
      }
      h.addMerged(g, bladeGeos, 0xf59e0b, 0.28, 0.08);

      // Center ONLY on Y and scale uniformly in XZ around the true hub pivot (0, 0).
      // Never use AABB-center fitGroupToSize on odd-blade rotors or the hub shifts off-shaft!
      g.updateMatrixWorld(true);
      let maxR = 0.001;
      let minY = Infinity;
      let maxY = -Infinity;
      const vTmp = new THREE.Vector3();
      g.traverse((c) => {
        if (!(c instanceof THREE.Mesh)) return;
        const pos = c.geometry.getAttribute("position");
        if (!pos) return;
        for (let idx = 0; idx < pos.count; idx++) {
          vTmp.fromBufferAttribute(pos, idx).applyMatrix4(c.matrixWorld);
          const rr = Math.hypot(vTmp.x, vTmp.z);
          if (rr > maxR) maxR = rr;
          if (vTmp.y < minY) minY = vTmp.y;
          if (vTmp.y > maxY) maxY = vTmp.y;
        }
      });
      const cy = Number.isFinite(minY) && Number.isFinite(maxY) ? (minY + maxY) / 2 : 0;
      for (const child of g.children) child.position.y -= cy;
      const sXZ = targetR / maxR;
      const curH = Math.max(0.001, maxY - minY);
      const sY = th / curH;

      const wrapper = new THREE.Group();
      wrapper.scale.set(sXZ, sY, sXZ);
      wrapper.add(g);
      const root = new THREE.Group();
      root.add(wrapper);
      return root;
    }

    case "esc_4in1":
    case "flight_controller_board":
    case "pdb": {
      const pcbColor =
        libraryKey === "flight_controller_board"
          ? 0x161b24
          : libraryKey === "esc_4in1"
            ? 0x15803d
            : 0x1d4ed8;
      // Rounded FR4 PCB
      h.addRoundBox(g, tw, th * 0.36, td, 0, -th * 0.2, 0, pcbColor, 0.48, 0.14, Math.min(2.2, Math.min(tw, td) * 0.06));
      // Central MCU / ASIC chip
      h.addRoundBox(g, tw * 0.26, th * 0.26, td * 0.26, 0, th * 0.08, 0, 0x111827, 0.35, 0.22, 0.35);
      if (libraryKey === "flight_controller_board") {
        // Metallic USB-C port on back edge with dark slot
        h.addRoundBox(g, tw * 0.26, th * 0.4, td * 0.2, 0, th * 0.12, -td * 0.41, 0xd4dbe4, 0.2, 0.94, 0.7);
        h.addBox(g, tw * 0.2, th * 0.18, td * 0.04, 0, th * 0.12, -td * 0.51, 0x0b0e14, 0.8, 0.1);
      }
      if (libraryKey === "esc_4in1") {
        const mos: THREE.BufferGeometry[] = [];
        for (const sx of [-0.28, 0.28]) {
          for (const sz of [-0.28, 0.28]) {
            const m = new THREE.BoxGeometry(tw * 0.18, th * 0.24, td * 0.18);
            m.translate(sx * tw, th * 0.05, sz * td);
            mos.push(m);
          }
        }
        h.addMerged(g, mos, 0x1e2530, 0.36, 0.4);
      }
      // Corner gold mounting rings + edge solder pads + micro SMD caps/resistors (merged!)
      const pads: THREE.BufferGeometry[] = [];
      for (const sx of [-0.4, 0.4]) {
        for (const sz of [-0.4, 0.4]) {
          const p = new THREE.CylinderGeometry(tw * 0.06, tw * 0.06, th * 0.42, 14);
          p.translate(sx * tw, -th * 0.18, sz * td);
          pads.push(p);
        }
      }
      // 3-phase motor edge solder pads on ESC / signal pads on FC
      const padCount = libraryKey === "esc_4in1" ? 6 : 5;
      for (let i = 0; i < padCount; i++) {
        const px = -tw * 0.28 + (i / (padCount - 1)) * (tw * 0.56);
        for (const sz of [-0.43, 0.43]) {
          const sp = new THREE.BoxGeometry(tw * 0.065, th * 0.09, td * 0.085);
          sp.translate(px, th * 0.01, sz * td);
          pads.push(sp);
        }
      }
      h.addMerged(g, pads, 0xe6b83f, 0.22, 0.94);

      const smds: THREE.BufferGeometry[] = [];
      for (const [sx, sz] of [
        [-0.28, 0],
        [0.28, 0],
        [-0.18, -0.25],
        [0.18, -0.25],
        [-0.18, 0.25],
        [0.18, 0.25],
        [0, 0.28],
      ] as const) {
        const c = new THREE.BoxGeometry(tw * 0.06, th * 0.14, td * 0.04);
        c.translate(sx * tw, th * 0.04, sz * td);
        smds.push(c);
      }
      h.addMerged(g, smds, 0xb58d58, 0.36, 0.08);
      return h.fitGroupToSize(g, size);
    }

    case "esc_single": {
      h.addRoundBox(g, tw, th, td, 0, 0, 0, 0x141820, 0.48, 0.12, Math.min(1.5, Math.min(tw, th, td) * 0.18));
      h.addRoundBox(g, tw * 0.82, th * 0.28, td * 0.72, 0, th * 0.4, 0, 0xd4a938, 0.28, 0.88, 0.4);
      return h.fitGroupToSize(g, size);
    }

    case "battery_lipo": {
      // Rounded foil pack + bright wrap band + XT60 connector stub + silicone leads
      h.addRoundBox(g, tw, th, td, 0, 0, 0, 0x1e2430, 0.38, 0.18, Math.min(3, Math.min(th, td) * 0.16));
      h.addRoundBox(g, tw * 0.74, th * 1.02, td * 1.02, -tw * 0.05, 0, 0, 0xf59e0b, 0.36, 0.06, Math.min(2.6, Math.min(th, td) * 0.14));
      const posLead = h.addCyl(g, 2.2, 2.2, tw * 0.18, tw * 0.54, th * 0.14, td * 0.18, 0xdc2626, 12, 0.5, 0.05);
      posLead.rotation.z = Math.PI / 2;
      const negLead = h.addCyl(g, 2.2, 2.2, tw * 0.18, tw * 0.54, th * 0.14, -td * 0.18, 0x0f172a, 12, 0.5, 0.05);
      negLead.rotation.z = Math.PI / 2;
      // Yellow XT60 plug tip
      h.addRoundBox(g, tw * 0.1, th * 0.36, td * 0.46, tw * 0.62, th * 0.14, 0, 0xfacc15, 0.4, 0.06, 0.6);
      return h.fitGroupToSize(g, size);
    }

    case "xt60": {
      h.addRoundBox(g, tw * 0.9, th, td, 0, 0, 0, 0xfacc15, 0.4, 0.06, 0.8);
      h.addCyl(g, td * 0.25, td * 0.25, tw * 0.4, tw * 0.4, 0, -td * 0.2, 0xe6b83f, 14, 0.22, 0.92).rotation.z = Math.PI / 2;
      h.addCyl(g, td * 0.25, td * 0.25, tw * 0.4, tw * 0.4, 0, td * 0.2, 0xe6b83f, 14, 0.22, 0.92).rotation.z = Math.PI / 2;
      return h.fitGroupToSize(g, size);
    }

    case "battery_strap": {
      const bandT = Math.max(1.5, th * 0.08);
      h.addRoundBox(g, tw, bandT, td, 0, th / 2 - bandT / 2, 0, 0x141820, 0.85, 0.02, 0.5);
      h.addRoundBox(g, tw, bandT, td, 0, -th / 2 + bandT / 2, 0, 0x141820, 0.85, 0.02, 0.5);
      h.addRoundBox(g, bandT, th, td, -tw / 2 + bandT / 2, 0, 0, 0x141820, 0.85, 0.02, 0.5);
      h.addRoundBox(g, bandT, th, td, tw / 2 - bandT / 2, 0, 0, 0x141820, 0.85, 0.02, 0.5);
      return h.fitGroupToSize(g, size);
    }

    case "fpv_camera": {
      h.addRoundBox(g, tw, th, td * 0.58, 0, 0, -td * 0.21, 0x1e2430, 0.36, 0.42, 1.2);
      const lens = h.addCyl(g, Math.min(tw, th) * 0.36, Math.min(tw, th) * 0.44, td * 0.48, 0, 0, td * 0.26, 0x0f172a, 24, 0.22, 0.68);
      lens.rotation.x = Math.PI / 2;
      const ring = h.addCyl(g, Math.min(tw, th) * 0.39, Math.min(tw, th) * 0.39, td * 0.08, 0, 0, td * 0.42, 0xd4dbe4, 24, 0.22, 0.92);
      ring.rotation.x = Math.PI / 2;
      const glass = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(tw, th) * 0.25, 20, 14),
        h.mat(0x38bdf8, 0.05, 0.15, { transparent: true, opacity: 0.78 })
      );
      glass.scale.z = 0.45;
      glass.position.set(0, 0, td * 0.48);
      g.add(glass);
      return h.fitGroupToSize(g, size);
    }

    case "vtx": {
      h.addRoundBox(g, tw, th * 0.5, td, 0, -th * 0.2, 0, 0x0f172a, 0.45, 0.2, 0.5);
      h.addRoundBox(g, tw * 0.78, th * 0.45, td * 0.78, 0, th * 0.2, 0, 0xd4dbe4, 0.22, 0.92, 0.5);
      return h.fitGroupToSize(g, size);
    }

    case "receiver": {
      h.addRoundBox(g, tw, th, td, 0, 0, 0, 0x1e3a8a, 0.48, 0.14, 0.4);
      h.addRoundBox(g, tw * 0.38, th * 0.6, td * 0.38, 0, th * 0.4, 0, 0x111827, 0.4, 0.25, 0.2);
      return h.fitGroupToSize(g, size);
    }

    case "antenna": {
      h.addCyl(g, tw * 0.18, tw * 0.22, th * 0.72, 0, -th * 0.14, 0, 0x1e2430, 14, 0.42, 0.35);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(tw, td) * 0.46, 20, 14),
        h.mat(0xdc2626, 0.28, 0.1)
      );
      cap.position.set(0, th * 0.32, 0);
      g.add(cap);
      return h.fitGroupToSize(g, size);
    }

    case "gps_module": {
      h.addRoundBox(g, tw, th * 0.45, td, 0, -th * 0.26, 0, 0x141820, 0.48, 0.12, 0.8);
      h.addRoundBox(g, tw * 0.8, th * 0.5, td * 0.8, 0, th * 0.22, 0, 0xe2e8f0, 0.28, 0.12, 0.6);
      h.addCyl(g, tw * 0.08, tw * 0.08, th * 0.1, 0, th * 0.48, 0, 0xd4a938, 12, 0.24, 0.92);
      return h.fitGroupToSize(g, size);
    }

    case "buzzer": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th, 0, 0, 0, 0x141820, 24, 0.45, 0.12);
      h.addCyl(g, r * 0.28, r * 0.28, th * 0.15, 0, th * 0.48, 0, 0xe6b83f, 14, 0.24, 0.92);
      return h.fitGroupToSize(g, size);
    }

    case "led_strip": {
      h.addRoundBox(g, tw, th * 0.65, td, 0, -th * 0.15, 0, 0x141820, 0.48, 0.12, 0.4);
      const diodes: THREE.BufferGeometry[] = [];
      for (const sx of [-0.35, -0.12, 0.12, 0.35]) {
        const d = new THREE.BoxGeometry(tw * 0.14, th * 0.45, td * 0.55);
        d.translate(sx * tw, th * 0.28, 0);
        diodes.push(d);
      }
      h.addMerged(g, diodes, 0x22d3ee, 0.15, 0.05);
      return h.fitGroupToSize(g, size);
    }

    case "landing_gear": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r * 0.72, r, th, 0, 0, 0, 0x1e2430, 18, 0.85, 0.04);
      return h.fitGroupToSize(g, size);
    }

    case "chassis_plate_acrylic": {
      const m = h.mat(0x93c5fd, 0.08, 0.05, { transparent: true, opacity: 0.62 });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(tw, th, td), m);
      g.add(plate);
      return g;
    }

    case "caster_ball": {
      h.addRoundBox(g, tw, th * 0.42, td, 0, th * 0.28, 0, 0x94a3b8, 0.28, 0.88, 0.8);
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(Math.min(tw, td) * 0.42, 22, 16),
        h.mat(0xe2e8f0, 0.14, 0.94)
      );
      ball.position.set(0, -th * 0.12, 0);
      g.add(ball);
      return h.fitGroupToSize(g, size);
    }

    case "servo_horn": {
      h.addRoundBox(g, tw * 0.82, th, td * 0.75, 0, 0, 0, 0xf8fafc, 0.36, 0.05, Math.min(1.5, td * 0.25));
      h.addCyl(g, td * 0.5, td * 0.5, th, -tw * 0.38, 0, 0, 0xf8fafc, 18, 0.36, 0.05);
      return h.fitGroupToSize(g, size);
    }

    case "arm_link": {
      // Rounded anodized beam with recessed dark pocket + stainless bearing hubs
      h.addRoundBox(g, tw * 0.82, th, td, 0, 0, 0, 0x64748b, 0.3, 0.78, Math.min(3, Math.min(th, td) * 0.18));
      h.addRoundBox(g, tw * 0.54, th * 0.6, td * 1.04, 0, 0, 0, 0x334155, 0.44, 0.55, Math.min(1.8, th * 0.14));
      for (const sx of [-tw * 0.4, tw * 0.4]) {
        h.addCyl(g, td * 0.52, td * 0.52, th, sx, 0, 0, 0x475569, 20, 0.28, 0.86);
        h.addCyl(g, td * 0.28, td * 0.28, th * 1.08, sx, 0, 0, 0xd8dee6, 16, 0.2, 0.94);
      }
      return h.fitGroupToSize(g, size);
    }

    case "gripper": {
      h.addRoundBox(g, tw * 0.85, th * 0.72, td * 0.4, 0, 0, -td * 0.28, 0x334155, 0.34, 0.68, Math.min(2.2, th * 0.16));
      for (const sx of [-tw * 0.34, tw * 0.34]) {
        h.addRoundBox(g, tw * 0.16, th * 0.82, td * 0.66, sx, 0, td * 0.17, 0xd8dee6, 0.26, 0.88, Math.min(1.4, tw * 0.05));
        // Dark rubber grip inner pad
        const inward = sx < 0 ? tw * 0.08 : -tw * 0.08;
        h.addBox(g, tw * 0.04, th * 0.72, td * 0.48, sx + inward, 0, td * 0.22, 0x141820, 0.9, 0.03);
      }
      return h.fitGroupToSize(g, size);
    }

    case "bearing": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th, 0, 0, 0, 0xd4dbe4, 28, 0.16, 0.95);
      h.addCyl(g, r * 0.78, r * 0.78, th * 1.02, 0, 0, 0, 0x334155, 24, 0.4, 0.45);
      h.addCyl(g, r * 0.52, r * 0.52, th * 1.05, 0, 0, 0, 0xd4dbe4, 22, 0.18, 0.94);
      h.addCyl(g, r * 0.34, r * 0.34, th * 1.08, 0, 0, 0, 0x0f172a, 18, 0.8, 0.1);
      return h.fitGroupToSize(g, size);
    }

    case "gear": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r * 0.84, r * 0.84, th, 0, 0, 0, 0x64748b, 28, 0.32, 0.78);
      h.addCyl(g, r * 0.3, r * 0.3, th * 1.15, 0, 0, 0, 0x475569, 18, 0.3, 0.82);
      const toothGeos: THREE.BufferGeometry[] = [];
      const teeth = 14;
      for (let i = 0; i < teeth; i++) {
        const ang = (i * Math.PI * 2) / teeth;
        const tooth = new THREE.BoxGeometry(r * 0.22, th, r * 0.14);
        tooth.rotateY(-ang);
        tooth.translate(Math.cos(ang) * r * 0.9, 0, Math.sin(ang) * r * 0.9);
        toothGeos.push(tooth);
      }
      h.addMerged(g, toothGeos, 0x64748b, 0.32, 0.78);
      return h.fitGroupToSize(g, size);
    }

    case "pulley": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th * 0.2, 0, th * 0.4, 0, 0xd4dbe4, 28, 0.22, 0.92);
      h.addCyl(g, r * 0.78, r * 0.78, th * 0.6, 0, 0, 0, 0x94a3b8, 28, 0.26, 0.88);
      h.addCyl(g, r, r, th * 0.2, 0, -th * 0.4, 0, 0xd4dbe4, 28, 0.22, 0.92);
      return h.fitGroupToSize(g, size);
    }

    case "timing_belt": {
      h.addRoundBox(g, tw, th, td * 0.18, 0, 0, -td * 0.41, 0x141820, 0.88, 0.02, 0.4);
      h.addRoundBox(g, tw, th, td * 0.18, 0, 0, td * 0.41, 0x141820, 0.88, 0.02, 0.4);
      return h.fitGroupToSize(g, size);
    }

    case "bracket_L": {
      const t = Math.max(2, Math.min(tw, th) * 0.16);
      h.addRoundBox(g, tw, t, td, 0, -th / 2 + t / 2, 0, 0x94a3b8, 0.26, 0.88, 0.6);
      h.addRoundBox(g, t, th, td, -tw / 2 + t / 2, 0, 0, 0x94a3b8, 0.26, 0.88, 0.6);
      return h.fitGroupToSize(g, size);
    }

    case "screw_M3": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th * 0.28, 0, th * 0.36, 0, 0x94a3b8, 16, 0.2, 0.94);
      h.addCyl(g, r * 0.56, r * 0.56, th * 0.72, 0, -th * 0.14, 0, 0xcbd5e1, 14, 0.24, 0.92);
      return h.fitGroupToSize(g, size);
    }

    case "nut": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th, 0, 0, 0, 0xcbd5e1, 6, 0.2, 0.94);
      return h.fitGroupToSize(g, size);
    }

    case "washer": {
      const r = Math.min(tw, td) / 2;
      h.addCyl(g, r, r, th, 0, 0, 0, 0xcbd5e1, 22, 0.18, 0.94);
      return h.fitGroupToSize(g, size);
    }

    default:
      return null;
  }
}
