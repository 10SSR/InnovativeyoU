import type { DesignBrief } from "../brief";
import type { DesignSpec, SpecAnimation, SpecConnection, SpecPart } from "../spec-schema";
import { validateAndFixShapes, type FreeformShape } from "../spec-v2";
import type { VariantDescriptor } from "./types";

function buildMultirotor(opts: {
  id: string;
  label: string;
  summary: string;
  rotorCount: number;
  armLenMm: number;
  propDiaMm: number;
  stretchZ?: number;
  hFrame?: boolean;
  withGimbal?: boolean;
  withRacingCanopy?: boolean;
  withSkids?: boolean;
  colorToken?: string;
}, brief: DesignBrief) {
  const parts: SpecPart[] = [];
  const connections: SpecConnection[] = [];
  const animations: SpecAnimation[] = [];
  const shapes: FreeformShape[] = [];
  const stackY = opts.withSkids ? 72 : 28;
  const stretchZ = opts.stretchZ ?? 1.0;

  // Central electronics stack (strict catalogue parts)
  parts.push(
    {
      id: "esc",
      libraryKey: "esc_4in1",
      sku: null,
      label: "4-in-1 ESC Stack",
      role: "driver",
      size: [36, 7, 36],
      position: [0, stackY, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "fc",
      libraryKey: "flight_controller_board",
      sku: null,
      label: "Flight Controller",
      role: "controller",
      size: [36, 8, 36],
      position: [0, stackY + 11, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "battery",
      libraryKey: "battery_lipo",
      sku: null,
      label: `${opts.rotorCount >= 6 ? "6S" : "4S"} LiPo Battery`,
      role: "power",
      size: [opts.rotorCount >= 6 ? 108 : 78, 30, opts.rotorCount >= 6 ? 48 : 36],
      position: [0, stackY + 34, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "rx",
      libraryKey: "receiver",
      sku: null,
      label: "Radio Receiver",
      role: "controller",
      size: [18, 4, 12],
      position: [-30, stackY + 8, 0],
      rotation: [0, 0, 0],
      notes: "",
    }
  );
  connections.push(
    { from: "fc", to: "esc", type: "wire", note: "8-pin stack harness" },
    { from: "battery", to: "esc", type: "wire", note: "XT60 power" },
    { from: "rx", to: "fc", type: "solder", note: "UART CRSF" }
  );

  // Center frame plates
  shapes.push(
    {
      id: "top_plate",
      kind: "box",
      label: "Upper Carbon Plate",
      group: "frame",
      materialRole: "dark",
      colorToken: opts.colorToken ?? "carbon",
      position: [0, stackY + 18, 0],
      rotation: [0, 0, 0],
      size: [opts.hFrame ? 148 : 88, 4, opts.hFrame ? 68 : 76],
    },
    {
      id: "bot_plate",
      kind: "box",
      label: "Lower Carbon Plate",
      group: "frame",
      materialRole: "dark",
      colorToken: opts.colorToken ?? "carbon",
      position: [0, stackY - 5, 0],
      rotation: [0, 0, 0],
      size: [opts.hFrame ? 148 : 88, 4, opts.hFrame ? 68 : 76],
    }
  );

  // Radial arms + motors + propellers
  const startDeg = opts.rotorCount === 4 ? 45 : 0;
  for (let i = 0; i < opts.rotorCount; i++) {
    const deg = startDeg + (360 / opts.rotorCount) * i;
    const rad = (deg * Math.PI) / 180;
    const mx = Math.round(Math.cos(rad) * opts.armLenMm);
    const mz = Math.round(Math.sin(rad) * opts.armLenMm * stretchZ);
    const dir = i % 2 === 0 ? "CW" : "CCW";
    const mId = `motor_${i + 1}`;
    const pId = `prop_${i + 1}`;

    parts.push(
      {
        id: mId,
        libraryKey: "motor_brushless",
        sku: null,
        label: `Motor ${i + 1} (${dir})`,
        role: "actuator",
        size: [28, 24, 28],
        position: [mx, stackY + 12, mz],
        rotation: [0, 0, 0],
        notes: "",
      },
      {
        id: pId,
        libraryKey: "propeller",
        sku: null,
        label: `Prop ${i + 1} (${dir})`,
        role: "actuator",
        size: [opts.propDiaMm, 9, opts.propDiaMm],
        position: [mx, stackY + 29, mz],
        rotation: [0, 0, 0],
        notes: "",
      }
    );

    const armLenActual = Math.hypot(mx, mz);
    const armAngleDeg = (-Math.atan2(mz, mx) * 180) / Math.PI;
    shapes.push({
      id: `arm_${i + 1}`,
      kind: "box",
      label: `Carbon Arm ${i + 1}`,
      group: "frame",
      materialRole: "body",
      colorToken: opts.colorToken ?? "carbon",
      position: [mx / 2, stackY - 2, mz / 2],
      rotation: [0, armAngleDeg, 0],
      size: [Math.max(20, armLenActual), 6, 16],
    });

    connections.push(
      { from: mId, to: "esc", type: "solder", note: "3-phase wires" },
      { from: pId, to: mId, type: "bolt", note: `${dir} prop nut` }
    );
    animations.push({
      id: `spin_${i + 1}`,
      label: `Spin prop ${i + 1} (${dir})`,
      targets: [pId],
      kind: "rotate",
      axis: "y",
      speed: dir === "CW" ? 6.0 : -6.0,
    });
  }

  if (opts.withRacingCanopy) {
    shapes.push({
      id: "racing_canopy",
      kind: "wedge",
      label: "FPV Racing Canopy",
      group: "body",
      materialRole: "accent",
      colorToken: "crimson",
      position: [12, stackY + 26, 0],
      rotation: [0, 0, 0],
      size: [72, 24, 44],
    });
    parts.push({
      id: "fpv_cam",
      libraryKey: "fpv_camera",
      sku: null,
      label: "Tilted FPV Camera",
      role: "sensor",
      size: [19, 19, 21],
      position: [38, stackY + 20, 0],
      rotation: [0, 90, 0],
      notes: "",
    });
    connections.push({ from: "fpv_cam", to: "fc", type: "wire", note: "Video feed" });
  }

  if (opts.withGimbal) {
    parts.push({
      id: "gimbal_cam",
      libraryKey: "fpv_camera",
      sku: null,
      label: "3-Axis Gimbal Camera",
      role: "sensor",
      size: [30, 28, 32],
      position: [52, stackY - 26, 0],
      rotation: [0, 90, 0],
      notes: "",
    });
    shapes.push(
      {
        id: "gimbal_yoke",
        kind: "box",
        label: "Gimbal Damping Yoke",
        group: "gimbal",
        materialRole: "metal",
        colorToken: "metal",
        position: [44, stackY - 14, 0],
        rotation: [0, 0, 0],
        size: [24, 26, 36],
      },
      {
        id: "gimbal_lens",
        kind: "cylinder",
        label: "Camera Lens Barrel",
        group: "gimbal",
        materialRole: "glass",
        colorToken: "glass",
        position: [72, stackY - 26, 0],
        rotation: [0, 0, 90],
        size: [18, 16, 18],
      }
    );
    connections.push({ from: "gimbal_cam", to: "fc", type: "wire", note: "Gimbal signal" });
  }

  if (opts.withSkids) {
    shapes.push(
      {
        id: "skid_strut",
        kind: "cylinder",
        label: "Landing Skid Strut",
        group: "landing",
        materialRole: "dark",
        colorToken: "carbon",
        position: [0, stackY / 2, 46],
        rotation: [0, 0, 0],
        size: [8, stackY, 8],
        mirrorX: true,
      },
      {
        id: "skid_rail",
        kind: "cylinder",
        label: "Landing Skid Rail",
        group: "landing",
        materialRole: "dark",
        colorToken: "rubber",
        position: [0, 4, 46],
        rotation: [0, 0, 90],
        size: [8, 154, 8],
        mirrorX: true,
      }
    );
  }

  const fixed = validateAndFixShapes(shapes, { family: "drone" });

  return {
    extrasApplied: [],
    spec: {
      specVersion: 1,
      title: brief.object_name.slice(0, 64),
      summary: `${brief.object_name} — ${opts.summary}`,
      units: "mm",
      family: "drone",
      variant: opts.id,
      styleKeywords: brief.style_keywords,
      assumptions: [
        `Original concept (${opts.label}) — ${opts.rotorCount} balanced rotors.`,
        "Concept model. Sizes are approximate — verify datasheets before fabrication.",
      ],
      openQuestions: [
        "Want to add a GPS module for return-to-home?",
        "Enter motor thrust (g) to estimate thrust-to-weight ratio.",
      ],
      parts,
      connections,
      animations,
      shapes: fixed.shapes,
    } satisfies DesignSpec,
  };
}

function buildFixedWingVariant(opts: {
  id: string;
  label: string;
  summary: string;
  wingspanMm: number;
  fuselageLenMm: number;
  flyingWing?: boolean;
  vtol?: boolean;
}, brief: DesignBrief) {
  const parts: SpecPart[] = [
    {
      id: "fc",
      libraryKey: "flight_controller_board",
      sku: null,
      label: "Flight Controller",
      role: "controller",
      size: [36, 8, 36],
      position: [12, 42, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "esc",
      libraryKey: "esc_single",
      sku: null,
      label: "Main Pusher ESC",
      role: "driver",
      size: [28, 6, 14],
      position: [-36, 40, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "battery",
      libraryKey: "battery_lipo",
      sku: null,
      label: "4S LiPo Battery",
      role: "power",
      size: [92, 26, 38],
      position: [56, 38, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "pusher_motor",
      libraryKey: "motor_brushless",
      sku: null,
      label: "Pusher Motor",
      role: "actuator",
      size: [28, 28, 28],
      position: [-opts.fuselageLenMm * 0.48, 46, 0],
      rotation: [0, 0, 90],
      notes: "",
    },
    {
      id: "pusher_prop",
      libraryKey: "propeller",
      sku: null,
      label: "Pusher Propeller",
      role: "actuator",
      size: [140, 10, 140],
      position: [-opts.fuselageLenMm * 0.54, 46, 0],
      rotation: [0, 0, 90],
      notes: "",
    },
  ];
  const connections: SpecConnection[] = [
    { from: "fc", to: "esc", type: "wire", note: "Throttle PWM" },
    { from: "battery", to: "esc", type: "wire", note: "XT60" },
    { from: "pusher_motor", to: "esc", type: "solder", note: "3-phase" },
    { from: "pusher_prop", to: "pusher_motor", type: "bolt", note: "" },
  ];
  const animations: SpecAnimation[] = [
    { id: "pusher_spin", label: "Spin pusher prop", targets: ["pusher_prop"], kind: "rotate", axis: "x", speed: 6.0 },
  ];

  const shapes: FreeformShape[] = opts.flyingWing
    ? [
        {
          id: "delta_wing",
          kind: "extrude",
          label: "Swept Delta Flying Wing",
          group: "wing",
          materialRole: "body",
          colorToken: "teal",
          position: [0, 42, 0],
          rotation: [90, 0, 0],
          size: [185, opts.wingspanMm, 20],
          profile: [
            [-95, -opts.wingspanMm / 2],
            [90, 0],
            [-95, opts.wingspanMm / 2],
            [-55, 0],
          ],
          depth: 20,
        },
        {
          id: "winglet",
          kind: "extrude",
          label: "Vertical Winglet",
          group: "tail",
          materialRole: "accent",
          colorToken: "crimson",
          position: [-65, 62, opts.wingspanMm * 0.48],
          rotation: [0, 0, 0],
          size: [54, 42, 5],
          mirrorX: true,
          profile: [
            [-26, -20],
            [26, -20],
            [-4, 22],
            [-26, 22],
          ],
          depth: 5,
        },
      ]
    : [
        {
          id: "fuselage",
          kind: "revolve",
          label: "Streamlined Fuselage Pod",
          group: "body",
          materialRole: "body",
          colorToken: "pearl",
          position: [0, 42, 0],
          rotation: [0, 0, -90],
          size: [52, opts.fuselageLenMm, 52],
          profile: [
            [0.01, -0.5],
            [0.24, -0.35],
            [0.5, 0.0],
            [0.44, 0.3],
            [0.01, 0.5],
          ],
        },
        {
          id: "main_wing",
          kind: "box",
          label: "Long Fixed Wing",
          group: "wing",
          materialRole: "body",
          colorToken: "cobalt",
          position: [8, 52, 0],
          rotation: [0, 0, 0],
          size: [68, 8, opts.wingspanMm],
        },
        {
          id: "tail_boom",
          kind: "cylinder",
          label: "Twin Tail Boom",
          group: "tail",
          materialRole: "dark",
          colorToken: "carbon",
          position: [-opts.fuselageLenMm * 0.32, 48, 88],
          rotation: [0, 0, 90],
          size: [8, opts.fuselageLenMm * 0.62, 8],
          mirrorX: true,
        },
        {
          id: "h_tail",
          kind: "box",
          label: "Horizontal Stabilizer",
          group: "tail",
          materialRole: "body",
          colorToken: "cobalt",
          position: [-opts.fuselageLenMm * 0.62, 76, 0],
          rotation: [0, 0, 0],
          size: [36, 5, 190],
        },
        {
          id: "v_tail",
          kind: "box",
          label: "Vertical Tail Fin",
          group: "tail",
          materialRole: "accent",
          colorToken: "crimson",
          position: [-opts.fuselageLenMm * 0.6, 64, 88],
          rotation: [0, 0, 0],
          size: [38, 36, 5],
          mirrorX: true,
        },
      ];

  if (opts.vtol) {
    const vtolCoords: Array<[number, number]> = [
      [58, 88],
      [58, -88],
      [-58, 88],
      [-58, -88],
    ];
    vtolCoords.forEach(([vx, vz], idx) => {
      parts.push(
        {
          id: `vtol_m_${idx + 1}`,
          libraryKey: "motor_brushless",
          sku: null,
          label: `Lift Motor ${idx + 1}`,
          role: "actuator",
          size: [24, 22, 24],
          position: [vx, 60, vz],
          rotation: [0, 0, 0],
          notes: "",
        },
        {
          id: `vtol_p_${idx + 1}`,
          libraryKey: "propeller",
          sku: null,
          label: `Lift Prop ${idx + 1}`,
          role: "actuator",
          size: [108, 8, 108],
          position: [vx, 74, vz],
          rotation: [0, 0, 0],
          notes: "",
        }
      );
      animations.push({
        id: `vtol_spin_${idx + 1}`,
        label: `Spin lift prop ${idx + 1}`,
        targets: [`vtol_p_${idx + 1}`],
        kind: "rotate",
        axis: "y",
        speed: idx % 2 === 0 ? 5.5 : -5.5,
      });
    });
  }

  const fixed = validateAndFixShapes(shapes, { family: "drone" });

  return {
    extrasApplied: [],
    spec: {
      specVersion: 1,
      title: brief.object_name.slice(0, 64),
      summary: `${brief.object_name} — ${opts.summary}`,
      units: "mm",
      family: "drone",
      variant: opts.id,
      styleKeywords: brief.style_keywords,
      assumptions: [
        `Original concept (${opts.label}).`,
        "Concept model. Sizes are approximate — verify datasheets before fabrication.",
      ],
      openQuestions: ["Want a nose FPV camera pod?", "Adjust wingspan for indoor vs outdoor flight?"],
      parts,
      connections,
      animations,
      shapes: fixed.shapes,
    } satisfies DesignSpec,
  };
}

export const DRONE_VARIANTS: VariantDescriptor[] = [
  {
    id: "vtol_drone",
    family: "drone",
    label: "VTOL Twin-Boom Drone",
    description: "Fixed-wing drone with twin booms, 4 vertical lift rotors, and a rear pusher prop.",
    match: (b) => /vtol/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    build: (b) => buildFixedWingVariant({ id: "vtol_drone", label: "VTOL Twin-Boom Drone", summary: "Vertical takeoff quad-plane with fixed wing, twin booms, 4 lift rotors, and rear pusher.", wingspanMm: 460, fuselageLenMm: 270, vtol: true }, b),
  },
  {
    id: "flying_wing",
    family: "drone",
    label: "Delta Flying Wing",
    description: "Tailless swept delta wing with vertical winglets and pusher prop.",
    match: (b) => /flying[\s-]*wing|delta/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    build: (b) => buildFixedWingVariant({ id: "flying_wing", label: "Delta Flying Wing", summary: "Compact tailless delta flying wing with dual winglets and rear pusher propeller.", wingspanMm: 440, fuselageLenMm: 185, flyingWing: true }, b),
  },
  {
    id: "fixed_wing_drone",
    family: "drone",
    label: "Fixed-Wing Mapping Drone",
    description: "Streamlined fuselage, long airfoil wing, twin tail boom, and rear pusher motor.",
    match: (b) => /fixed[\s-]*wing/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    build: (b) => buildFixedWingVariant({ id: "fixed_wing_drone", label: "Fixed-Wing Mapping Drone", summary: "Efficient twin-boom fixed-wing UAV with streamlined fuselage and pusher prop.", wingspanMm: 500, fuselageLenMm: 280 }, b),
  },
  {
    id: "octocopter",
    family: "drone",
    label: "Heavy-Lift Octocopter",
    description: "8-arm radial multirotor with tall landing skids and redundant lift.",
    match: (b) => b.count_hints.rotors === 8 || /octo/i.test(b.object_name),
    build: (b) => buildMultirotor({ id: "octocopter", label: "Heavy-Lift Octocopter", summary: "8-rotor heavy-lift radial frame with landing skids.", rotorCount: 8, armLenMm: 168, propDiaMm: 112, withSkids: true }, b),
  },
  {
    id: "hexacopter",
    family: "drone",
    label: "6-Rotor Hexacopter",
    description: "6-arm symmetrical hexacopter with landing skids and high payload margin.",
    match: (b) => b.count_hints.rotors === 6 || /hexa/i.test(b.object_name),
    build: (b) => buildMultirotor({ id: "hexacopter", label: "6-Rotor Hexacopter", summary: "6-rotor symmetrical hexacopter with landing skids and redundant lift.", rotorCount: 6, armLenMm: 152, propDiaMm: 118, withSkids: true }, b),
  },
  {
    id: "tricopter",
    family: "drone",
    label: "Y-Frame Tricopter",
    description: "3-arm Y-frame multirotor with lightweight silhouette.",
    match: (b) => b.count_hints.rotors === 3 || /tricopt/i.test(b.object_name),
    build: (b) => buildMultirotor({ id: "tricopter", label: "Y-Frame Tricopter", summary: "3-arm lightweight Y-frame tricopter.", rotorCount: 3, armLenMm: 128, propDiaMm: 127 }, b),
  },
  {
    id: "camera_gimbal",
    family: "drone",
    label: "Camera Gimbal Drone",
    description: "Aerial photography quadcopter with tall landing skids and front 3-axis camera gimbal.",
    match: (b) => /gimbal|camera/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    build: (b) => buildMultirotor({ id: "camera_gimbal", label: "Camera Gimbal Drone", summary: "Aerial photography quadcopter with tall skids and suspended front camera gimbal pod.", rotorCount: 4, armLenMm: 146, propDiaMm: 138, withGimbal: true, withSkids: true, colorToken: "silver" }, b),
  },
  {
    id: "racing_freestyle",
    family: "drone",
    label: "Racing Freestyle Quad",
    description: "Compact stretched quad with protective FPV canopy and tilted camera.",
    match: (b) => /racing|freestyle|fpv/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    build: (b) => buildMultirotor({ id: "racing_freestyle", label: "Racing Freestyle Quad", summary: "Compact freestyle quad with protective wedge canopy and tilted FPV camera.", rotorCount: 4, armLenMm: 108, propDiaMm: 120, stretchZ: 0.9, withRacingCanopy: true }, b),
  },
  {
    id: "h_frame",
    family: "drone",
    label: "H-Frame Quadcopter",
    description: "Long central fuselage deck with wide side motor mounts.",
    match: (b) => /h[\s-]*frame/i.test(b.object_name),
    build: (b) => buildMultirotor({ id: "h_frame", label: "H-Frame Quadcopter", summary: "Long H-frame deck designed for wide forward camera clearance.", rotorCount: 4, armLenMm: 124, propDiaMm: 122, hFrame: true }, b),
  },
  {
    id: "stretched_x",
    family: "drone",
    label: "Stretched-X Quadcopter",
    description: "Elongated X-frame for clean pitch stability.",
    match: (b) => /stretched/i.test(b.object_name),
    build: (b) => buildMultirotor({ id: "stretched_x", label: "Stretched-X Quadcopter", summary: "Stretched-X geometry giving extra pitch authority and clean airflow.", rotorCount: 4, armLenMm: 128, propDiaMm: 125, stretchZ: 1.24 }, b),
  },
  {
    id: "true_x_quad",
    family: "drone",
    label: "True-X Quadcopter",
    description: "Balanced symmetrical 4-motor X-frame quadcopter.",
    match: () => true,
    build: (b) => buildMultirotor({ id: "true_x_quad", label: "True-X Quadcopter", summary: "Symmetrical True-X quadcopter with alternating CW/CCW props and central FC stack.", rotorCount: 4, armLenMm: 118, propDiaMm: 127 }, b),
  },
];
