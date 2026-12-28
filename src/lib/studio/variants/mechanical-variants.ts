import type { DesignBrief } from "../brief";
import type { DesignSpec, SpecAnimation, SpecConnection, SpecPart } from "../spec-schema";
import { validateAndFixShapes, type FreeformShape } from "../spec-v2";
import type { VariantDescriptor } from "./types";

function buildAircraft(brief: DesignBrief): DesignSpec {
  const isJet = /jet|fighter/i.test(`${brief.object_name} ${brief.style_keywords.join(" ")}`);
  const isGlider = /glider/i.test(`${brief.object_name} ${brief.style_keywords.join(" ")}`);
  const wingspan = isGlider ? 640 : isJet ? 360 : 480;
  const fuseLen = isJet ? 400 : 340;
  const variant = isJet ? "aircraft_jet" : isGlider ? "aircraft_glider" : "aircraft_prop";

  const parts: SpecPart[] = [
    { id: "fc", libraryKey: "flight_controller_board", sku: null, label: "Avionics Controller", role: "controller", size: [36, 8, 36], position: [20, 68, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "battery_lipo", sku: null, label: "LiPo Flight Battery", role: "power", size: [86, 26, 36], position: [68, 66, 0], rotation: [0, 0, 0], notes: "" },
    { id: "rx", libraryKey: "receiver", sku: null, label: "Radio Receiver", role: "controller", size: [18, 4, 12], position: [-28, 68, 0], rotation: [0, 0, 0], notes: "" },
    { id: "servo_ail", libraryKey: "sg90_servo", sku: null, label: "Aileron Servo", role: "actuator", size: [26, 22, 10], position: [12, 74, 62], rotation: [0, 0, 0], notes: "" },
    { id: "motor", libraryKey: "motor_brushless", sku: null, label: isJet ? "EDF Ducted Fan" : "Nose Motor", role: "actuator", size: [28, 28, 28], position: [isJet ? -40 : fuseLen * 0.48, 68, 0], rotation: [0, 0, 90], notes: "" },
    { id: "esc", libraryKey: "esc_single", sku: null, label: "Brushless ESC", role: "driver", size: [34, 8, 18], position: [isJet ? -10 : fuseLen * 0.34, 68, 0], rotation: [0, 0, 0], notes: "Speed controller between battery and brushless motor." },
  ];
  const connections: SpecConnection[] = [
    { from: "battery", to: "fc", type: "wire", note: "XT60 power" },
    { from: "rx", to: "fc", type: "wire", note: "SBUS/CRSF" },
    { from: "servo_ail", to: "fc", type: "wire", note: "PWM" },
    { from: "motor", to: "fc", type: "wire", note: "ESC throttle" },
  ];
  const animations: SpecAnimation[] = [];

  if (!isJet) {
    parts.push({ id: "prop", libraryKey: "propeller", sku: null, label: "Front Propeller", role: "actuator", size: [132, 10, 132], position: [fuseLen * 0.53, 68, 0], rotation: [0, 0, 90], notes: "" });
    connections.push({ from: "prop", to: "motor", type: "bolt", note: "Spinner nut" });
    animations.push({ id: "spin_prop", label: "Spin propeller", targets: ["prop"], kind: "rotate", axis: "x", speed: 6.0 });
  }

  const shapes: FreeformShape[] = [
    {
      id: "fuselage",
      kind: "revolve",
      label: "Aeroplane Fuselage",
      group: "fuselage",
      materialRole: "body",
      colorToken: isJet ? "silver" : "pearl",
      position: [0, 68, 0],
      rotation: [0, 0, -90],
      size: [58, fuseLen, 58],
      profile: [
        [0.01, -0.5],
        [0.14, -0.44],
        [0.42, -0.15],
        [0.5, 0.14],
        [0.32, 0.4],
        [0.01, 0.5],
      ],
    },
    {
      id: "cockpit",
      kind: "capsule",
      label: "Cockpit Canopy",
      group: "cabin",
      materialRole: "glass",
      colorToken: "glass",
      position: [42, 92, 0],
      rotation: [0, 0, 90],
      size: [28, 76, 30],
    },
    {
      id: "main_wing",
      kind: "extrude",
      label: "Swept Airfoil Main Wing",
      group: "wing",
      materialRole: "body",
      colorToken: isJet ? "slate" : "cobalt",
      position: [12, isJet ? 66 : 84, 0],
      rotation: [90, 0, 0],
      size: [isJet ? 120 : 78, wingspan, 10],
      profile: isJet
        ? [
            [-58, -wingspan / 2],
            [42, -24],
            [62, 0],
            [42, 24],
            [-58, wingspan / 2],
            [-28, 0],
          ]
        : [
            [-36, -wingspan / 2],
            [38, -wingspan * 0.46],
            [38, wingspan * 0.46],
            [-36, wingspan / 2],
          ],
      depth: 10,
    },
    {
      id: "h_tail",
      kind: "box",
      label: "Horizontal Tailplane",
      group: "tail",
      materialRole: "body",
      colorToken: "cobalt",
      position: [-fuseLen * 0.4, 76, 0],
      rotation: [0, 0, 0],
      size: [42, 5, 162],
    },
    {
      id: "v_tail",
      kind: "extrude",
      label: "Vertical Tail Fin",
      group: "tail",
      materialRole: "accent",
      colorToken: "crimson",
      position: [-fuseLen * 0.38, 108, 0],
      rotation: [0, 0, 0],
      size: [66, 68, 6],
      profile: [
        [-32, -32],
        [30, -32],
        [-8, 34],
        [-32, 34],
      ],
      depth: 6,
    },
    {
      id: "landing_strut",
      kind: "cylinder",
      label: "Main Landing Gear Strut",
      group: "landing",
      materialRole: "metal",
      colorToken: "metal",
      position: [36, 36, 42],
      rotation: [0, 0, 0],
      size: [6, 54, 6],
      mirrorX: true,
    },
    {
      id: "landing_wheel",
      kind: "cylinder",
      label: "Landing Gear Wheel",
      group: "landing",
      materialRole: "rubber",
      colorToken: "rubber",
      position: [36, 12, 42],
      rotation: [90, 0, 0],
      size: [24, 10, 24],
      mirrorX: true,
    },
  ];

  const fixed = validateAndFixShapes(shapes, { family: "aircraft" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: `${brief.object_name} — Streamlined revolved fuselage, swept wings, cockpit canopy, tailplane, vertical fin, and landing gear.`,
    units: "mm",
    family: "aircraft",
    variant,
    styleKeywords: brief.style_keywords,
    assumptions: [
      "Original concept silhouette (revolved fuselage + swept wing profile).",
      "Concept model. Sizes are approximate — check CG and wing loading before flight.",
    ],
    openQuestions: ["Want twin engines mounted under the wings?", "Adjust wingspan for indoor glider vs powered RC plane?"],
    parts,
    connections,
    animations,
    shapes: fixed.shapes,
  };
}

function buildBionicHand(brief: DesignBrief): DesignSpec {
  const fingerCount = Math.min(5, Math.max(3, brief.count_hints.fingers ?? 5));
  const shapes: FreeformShape[] = [
    // Forearm cuff with servo bay housing
    {
      id: "forearm",
      kind: "box",
      label: "Forearm Servo Bay Shell",
      group: "forearm",
      materialRole: "body",
      colorToken: "pearl",
      position: [-110, 32, 0],
      rotation: [0, 0, 0],
      size: [128, 42, 76],
    },
    {
      id: "wrist_cuff",
      kind: "cylinder",
      label: "Articulated Wrist Cuff",
      group: "wrist",
      materialRole: "dark",
      colorToken: "carbon",
      position: [-36, 32, 0],
      rotation: [0, 0, 90],
      size: [54, 24, 54],
    },
    // Sculpted palm
    {
      id: "palm",
      kind: "extrude",
      label: "Sculpted Palm Core",
      group: "palm",
      materialRole: "body",
      colorToken: "pearl",
      position: [18, 30, 0],
      rotation: [90, 0, 0],
      size: [84, 86, 26],
      profile: [
        [-42, -34],
        [42, -42],
        [42, 42],
        [-42, 34],
      ],
      depth: 26,
    },
    {
      id: "palm_accent",
      kind: "box",
      label: "Dorsal Tendon Plate",
      group: "palm",
      materialRole: "accent",
      colorToken: "dark",
      position: [18, 45, 0],
      rotation: [0, 0, 0],
      size: [68, 5, 62],
    },
  ];

  // 4 main articulated fingers (each with 3 phalanges + 2 knuckle rings!)
  const mainFingers = Math.min(4, fingerCount);
  const zOffsets = [-32, -10, 12, 32];
  const lenScales = [0.92, 1.04, 0.96, 0.78];
  for (let f = 0; f < mainFingers; f++) {
    const z = zOffsets[f]!;
    const sc = lenScales[f]!;
    const p1 = Math.round(36 * sc);
    const p2 = Math.round(26 * sc);
    const p3 = Math.round(20 * sc);
    const x1 = 60 + p1 / 2;
    const x2 = 60 + p1 + p2 / 2;
    const x3 = 60 + p1 + p2 + p3 / 2;

    shapes.push(
      {
        id: `f${f + 1}_prox`,
        kind: "capsule",
        label: `Finger ${f + 1} Proximal Phalanx`,
        group: `finger_${f + 1}`,
        materialRole: "body",
        colorToken: "silver",
        position: [x1, 30, z],
        rotation: [0, 0, 90],
        size: [14, p1, 14],
      },
      {
        id: `f${f + 1}_mid`,
        kind: "capsule",
        label: `Finger ${f + 1} Middle Phalanx`,
        group: `finger_${f + 1}`,
        materialRole: "body",
        colorToken: "pearl",
        position: [x2, 28, z],
        rotation: [0, 0, 96],
        size: [12, p2, 12],
      },
      {
        id: `f${f + 1}_dist`,
        kind: "capsule",
        label: `Finger ${f + 1} Distal Tip`,
        group: `finger_${f + 1}`,
        materialRole: "rubber",
        colorToken: "rubber",
        position: [x3, 24, z],
        rotation: [0, 0, 108],
        size: [11, p3, 11],
      },
      {
        id: `f${f + 1}_knuckle`,
        kind: "cylinder",
        label: `Finger ${f + 1} Knuckle Joint`,
        group: `finger_${f + 1}`,
        materialRole: "dark",
        colorToken: "carbon",
        position: [60, 30, z],
        rotation: [90, 0, 0],
        size: [15, 16, 15],
      }
    );
  }

  // Opposable thumb on its own angled axis (when fingerCount >= 5)
  if (fingerCount >= 5) {
    shapes.push(
      {
        id: "thumb_base",
        kind: "sphere",
        label: "Thumb CMC Ball Joint",
        group: "finger_5",
        materialRole: "dark",
        colorToken: "carbon",
        position: [12, 26, -46],
        rotation: [0, 0, 0],
        size: [20, 20, 20],
      },
      {
        id: "thumb_prox",
        kind: "capsule",
        label: "Thumb Proximal Phalanx",
        group: "finger_5",
        materialRole: "body",
        colorToken: "silver",
        position: [32, 24, -64],
        rotation: [0, 42, 90],
        size: [15, 32, 15],
      },
      {
        id: "thumb_dist",
        kind: "capsule",
        label: "Thumb Distal Tip",
        group: "finger_5",
        materialRole: "rubber",
        colorToken: "rubber",
        position: [52, 20, -78],
        rotation: [0, 48, 98],
        size: [13, 26, 13],
      }
    );
  }

  // Electronics: 5 micro servos inside forearm bay + controller + battery
  const parts: SpecPart[] = [
    { id: "mcu", libraryKey: "arduino_nano", sku: null, label: "Arduino Nano Controller", role: "controller", size: [45, 10, 18], position: [-144, 52, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [-122, 18, 22], rotation: [0, 0, 0], notes: "" },
  ];
  const connections: SpecConnection[] = [
    { from: "battery", to: "mcu", type: "wire", note: "Main power" },
  ];
  for (let s = 0; s < fingerCount; s++) {
    const sid = `servo_f${s + 1}`;
    parts.push({
      id: sid,
      libraryKey: "sg90_servo",
      sku: null,
      label: `Tendon Servo ${s + 1}`,
      role: "actuator",
      size: [28, 22, 11],
      position: [-102 + (s % 2) * 32, 34, -26 + s * 13],
      rotation: [0, 0, 0],
      notes: "Pulls fishing-line tendon for finger flexion",
    });
    connections.push({ from: sid, to: "mcu", type: "wire", note: `PWM D${s + 3}` });
  }

  const fixed = validateAndFixShapes(shapes, { family: "hand" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: `${brief.object_name} — Sculpted palm, ${fingerCount} articulated fingers (3 phalanges each, opposable thumb), wrist cuff, and forearm servo bay with tendon actuators.`,
    units: "mm",
    family: "hand",
    variant: "bionic_hand",
    styleKeywords: brief.style_keywords,
    assumptions: [
      `Concept bionic hand with ${fingerCount} articulated finger groups and forearm tendon servos.`,
      "Concept model. Sizes are approximate — tendons and elastic return bands required.",
    ],
    openQuestions: ["Want EMG muscle sensor pads added to the forearm cuff?", "Add a wrist rotation servo?"],
    parts,
    connections,
    animations: [],
    shapes: fixed.shapes,
  };
}

function buildQuadrupedDog(brief: DesignBrief): DesignSpec {
  const parts: SpecPart[] = [
    { id: "mcu", libraryKey: "esp32_devkit", sku: null, label: "ESP32 Gait Controller", role: "controller", size: [52, 12, 28], position: [20, 126, 0], rotation: [0, 0, 0], notes: "" },
    { id: "imu", libraryKey: "mpu6050", sku: null, label: "MPU6050 Balance IMU", role: "sensor", size: [21, 5, 16], position: [-20, 126, 0], rotation: [0, 0, 0], notes: "" },
    { id: "cam", libraryKey: "hc_sr04", sku: null, label: "Front Vision / Range Sensor", role: "sensor", size: [45, 20, 15], position: [108, 108, 0], rotation: [0, 90, 0], notes: "" },
    { id: "battery", libraryKey: "battery_lipo", sku: null, label: "3S LiPo Pack", role: "power", size: [78, 28, 36], position: [-18, 92, 0], rotation: [0, 0, 0], notes: "" },
  ];
  const connections: SpecConnection[] = [
    { from: "imu", to: "mcu", type: "wire", note: "I2C" },
    { from: "cam", to: "mcu", type: "wire", note: "TRIG/ECHO" },
    { from: "battery", to: "mcu", type: "wire", note: "Power" },
  ];
  const shapes: FreeformShape[] = [
    {
      id: "torso",
      kind: "box",
      label: "Quadruped Main Chassis",
      group: "body",
      materialRole: "body",
      colorToken: "amber",
      position: [0, 108, 0],
      rotation: [0, 0, 0],
      size: [190, 44, 78],
    },
    {
      id: "head_shell",
      kind: "wedge",
      label: "Angled Sensor Head",
      group: "head",
      materialRole: "dark",
      colorToken: "stealth",
      position: [98, 108, 0],
      rotation: [0, 0, 0],
      size: [40, 38, 62],
    },
    {
      id: "rear_bumper",
      kind: "box",
      label: "Rear Grab Handle",
      group: "body",
      materialRole: "dark",
      colorToken: "carbon",
      position: [-96, 114, 0],
      rotation: [0, 0, 0],
      size: [16, 16, 56],
    },
  ];
  const hipCoords: Array<[string, number]> = [
    ["f", 72],
    ["r", -72],
  ];
  for (const [end, hx] of hipCoords) {
    for (const side of [-1, 1]) {
      const tag = `${end}_${side < 0 ? "l" : "r"}`;
      const hz = side * 52;
      parts.push({
        id: `hip_servo_${tag}`,
        libraryKey: "sg90_servo",
        sku: null,
        label: `Hip Servo ${tag.toUpperCase()}`,
        role: "actuator",
        size: [28, 22, 12],
        position: [hx, 104, side * 44],
        rotation: [0, 0, 0],
        notes: "",
      });
      connections.push({ from: `hip_servo_${tag}`, to: "mcu", type: "wire", note: "PWM" });
      shapes.push(
        {
          id: `thigh_${tag}`,
          kind: "capsule",
          label: `Thigh ${tag.toUpperCase()}`,
          group: `leg_${tag}`,
          materialRole: "body",
          colorToken: "dark",
          position: [hx - 8, 72, hz],
          rotation: [0, 0, -24],
          size: [16, 62, 16],
        },
        {
          id: `shin_${tag}`,
          kind: "capsule",
          label: `Shin ${tag.toUpperCase()}`,
          group: `leg_${tag}`,
          materialRole: "metal",
          colorToken: "silver",
          position: [hx + 6, 30, hz],
          rotation: [0, 0, 22],
          size: [13, 58, 13],
        },
        {
          id: `paw_${tag}`,
          kind: "sphere",
          label: `Rubber Paw ${tag.toUpperCase()}`,
          group: `leg_${tag}`,
          materialRole: "rubber",
          colorToken: "rubber",
          position: [hx + 18, 8, hz],
          rotation: [0, 0, 0],
          size: [18, 16, 18],
        }
      );
    }
  }
  const fixed = validateAndFixShapes(shapes, { family: "quadruped" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: `${brief.object_name} — 4-legged dog robot with chamfered body, front sensor head, 4 articulated thigh/shin legs, rubber paws, IMU, and ESP32 controller.`,
    units: "mm",
    family: "quadruped",
    variant: "quadruped_dog",
    styleKeywords: brief.style_keywords,
    assumptions: ["Concept model (4-leg dog robot). Sizes are approximate."],
    openQuestions: ["Add 3rd shoulder abduction servo per leg (12-DOF)?"],
    parts,
    connections,
    animations: [],
    shapes: fixed.shapes,
  };
}

function buildHumanoid(brief: DesignBrief): DesignSpec {
  const parts: SpecPart[] = [
    { id: "mcu", libraryKey: "esp32_devkit", sku: null, label: "Main Controller", role: "controller", size: [52, 12, 28], position: [0, 178, 0], rotation: [0, 0, 0], notes: "" },
    { id: "imu", libraryKey: "mpu6050", sku: null, label: "Torso IMU", role: "sensor", size: [21, 5, 16], position: [0, 160, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "battery_lipo", sku: null, label: "Backpack LiPo", role: "power", size: [56, 36, 26], position: [-28, 168, 0], rotation: [0, 0, 0], notes: "" },
    { id: "head_sensor", libraryKey: "hc_sr04", sku: null, label: "Eye Range Sensor", role: "sensor", size: [38, 16, 12], position: [24, 240, 0], rotation: [0, 90, 0], notes: "" },
  ];
  const connections: SpecConnection[] = [
    { from: "imu", to: "mcu", type: "wire", note: "I2C" },
    { from: "head_sensor", to: "mcu", type: "wire", note: "" },
    { from: "battery", to: "mcu", type: "wire", note: "" },
  ];
  const shapes: FreeformShape[] = [
    { id: "head", kind: "box", label: "Robot Head", group: "head", materialRole: "body", colorToken: "pearl", position: [0, 240, 0], rotation: [0, 0, 0], size: [46, 48, 52] },
    { id: "visor", kind: "box", label: "Visor Bar", group: "head", materialRole: "glass", colorToken: "glass", position: [24, 242, 0], rotation: [0, 0, 0], size: [6, 16, 44] },
    { id: "torso", kind: "box", label: "Chest Torso", group: "torso", materialRole: "body", colorToken: "cobalt", position: [0, 174, 0], rotation: [0, 0, 0], size: [48, 86, 86] },
    { id: "pelvis", kind: "box", label: "Pelvis Hip Block", group: "torso", materialRole: "dark", colorToken: "carbon", position: [0, 122, 0], rotation: [0, 0, 0], size: [44, 22, 74] },
    { id: "shoulder", kind: "sphere", label: "Shoulder Joint", group: "arm", materialRole: "dark", colorToken: "dark", position: [0, 204, 56], rotation: [0, 0, 0], size: [26, 26, 26], mirrorX: true },
    { id: "upper_arm", kind: "capsule", label: "Upper Arm", group: "arm", materialRole: "body", colorToken: "silver", position: [0, 176, 62], rotation: [0, 0, 0], size: [18, 56, 18], mirrorX: true },
    { id: "forearm", kind: "capsule", label: "Forearm", group: "arm", materialRole: "body", colorToken: "pearl", position: [12, 134, 62], rotation: [0, 0, 28], size: [16, 52, 16], mirrorX: true },
    { id: "thigh", kind: "capsule", label: "Upper Leg", group: "leg", materialRole: "body", colorToken: "silver", position: [0, 82, 26], rotation: [0, 0, 0], size: [24, 62, 24], mirrorX: true },
    { id: "shin", kind: "capsule", label: "Lower Leg", group: "leg", materialRole: "body", colorToken: "cobalt", position: [0, 34, 26], rotation: [0, 0, 0], size: [22, 54, 22], mirrorX: true },
    { id: "foot", kind: "box", label: "Flat Stabilizer Foot", group: "leg", materialRole: "rubber", colorToken: "dark", position: [12, 7, 26], rotation: [0, 0, 0], size: [64, 14, 34], mirrorX: true },
  ];
  const fixed = validateAndFixShapes(shapes, { family: "humanoid" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: `${brief.object_name} — Bipedal humanoid robot with sensor head, visor, chest torso, symmetric arms, legs, wide flat feet, IMU, and backpack LiPo.`,
    units: "mm",
    family: "humanoid",
    variant: "humanoid_biped",
    styleKeywords: brief.style_keywords,
    assumptions: ["Concept bipedal humanoid layout. Sizes are approximate."],
    openQuestions: ["Add servo-driven hands or waist twist joint?"],
    parts,
    connections,
    animations: [],
    shapes: fixed.shapes,
  };
}

function buildTankRover(brief: DesignBrief): DesignSpec {
  const isTank = /tank/i.test(`${brief.object_name} ${brief.style_keywords.join(" ")}`);
  const isLine = /line/i.test(brief.object_name);
  const parts: SpecPart[] = [
    { id: "chassis", libraryKey: "chassis_plate", sku: null, label: "Armored Deck", role: "structure", generic: true, size: [190, 6, 118], position: [0, 38, 0], rotation: [0, 0, 0], notes: "" },
    { id: "mcu", libraryKey: "arduino_uno", sku: null, label: "Arduino Uno Controller", role: "controller", size: [69, 14, 53], position: [-10, 48, 0], rotation: [0, 0, 0], notes: "" },
    { id: "driver", libraryKey: "l298n", sku: null, label: "L298N Motor Driver", role: "driver", size: [43, 27, 43], position: [-62, 54, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Pack", role: "power", size: [76, 21, 22], position: [24, 24, 0], rotation: [0, 0, 0], notes: "" },
    { id: "sensor", libraryKey: isLine ? "ir_obstacle" : "hc_sr04", sku: null, label: isLine ? "IR Line Array" : "HC-SR04 Obstacle Sensor", role: "sensor", size: [45, 20, 15], position: [104, 48, 0], rotation: [0, 90, 0], notes: "" },
  ];
  const shapes: FreeformShape[] = isTank
    ? [
        { id: "hull", kind: "wedge", label: "Sloped Tank Hull", group: "body", materialRole: "body", colorToken: "olive", position: [0, 48, 0], rotation: [0, 0, 0], size: [216, 40, 128] },
        { id: "track_pod", kind: "box", label: "Tracked Side Pod", group: "drive", materialRole: "rubber", colorToken: "dark", position: [0, 24, 72], rotation: [0, 0, 0], size: [224, 48, 28], mirrorX: true },
        { id: "turret", kind: "cylinder", label: "Rotating Turret Dome", group: "turret", materialRole: "body", colorToken: "olive", position: [-10, 82, 0], rotation: [0, 0, 0], size: [92, 32, 92] },
        { id: "barrel", kind: "cylinder", label: "Sensor Mast / Cannon Tube", group: "turret", materialRole: "metal", colorToken: "dark", position: [72, 82, 0], rotation: [0, 0, 90], size: [12, 108, 12] },
      ]
    : [
        { id: "deck_upper", kind: "box", label: "Upper Rover Deck", group: "body", materialRole: "body", colorToken: "teal", position: [0, 62, 0], rotation: [0, 0, 0], size: [164, 5, 110] },
        { id: "bumper", kind: "box", label: "Front Sensor Bumper", group: "body", materialRole: "dark", colorToken: "dark", position: [98, 42, 0], rotation: [0, 0, 0], size: [14, 18, 118] },
      ];
  const wheelIds: string[] = [];
  for (const wx of [62, -62]) {
    for (const side of [-1, 1]) {
      const wid = `wheel_${wx > 0 ? "f" : "r"}_${side < 0 ? "l" : "r"}`;
      wheelIds.push(wid);
      parts.push({ id: wid, libraryKey: "wheel", sku: null, label: `Wheel ${wid}`, role: "actuator", size: [24, 58, 58], position: [wx, 29, side * 72], rotation: [0, 90, 0], notes: "" });
    }
  }
  const fixed = validateAndFixShapes(shapes, { family: "tank_rover" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: isTank
      ? `${brief.object_name} — Sloped armored tank rover with twin track pods, rotating turret dome, sensor barrel, and electronics.`
      : `${brief.object_name} — Dual-deck differential-drive rover with 4 wheels, L298N driver, ultrasonic sensor, and Arduino Uno.`,
    units: "mm",
    family: "tank_rover",
    variant: isTank ? "tank_treaded" : "rover_4wd_explorer",
    styleKeywords: brief.style_keywords,
    assumptions: ["Concept model. Sizes are approximate."],
    openQuestions: ["Want a pan-tilt camera turret on top?"],
    parts,
    connections: [
      { from: "mcu", to: "chassis", type: "screw", note: "" },
      { from: "driver", to: "mcu", type: "wire", note: "" },
      { from: "battery", to: "driver", type: "wire", note: "" },
      { from: "sensor", to: "mcu", type: "wire", note: "" },
    ],
    animations: isTank
      ? [{ id: "turret_scan", label: "Scan sensor", targets: ["sensor"], kind: "oscillate", axis: "y", speed: 0.8 }]
      : [{ id: "drive_spin", label: "Drive wheels", targets: wheelIds, kind: "rotate", axis: "z", speed: 2.0 }],
    shapes: fixed.shapes,
  };
}

function buildRocket(brief: DesignBrief): DesignSpec {
  const parts: SpecPart[] = [
    { id: "fc", libraryKey: "flight_controller_board", sku: null, label: "Avionics Altimeter Board", role: "controller", size: [36, 8, 36], position: [0, 210, 0], rotation: [0, 0, 0], notes: "" },
    { id: "imu", libraryKey: "mpu6050", sku: null, label: "Flight IMU", role: "sensor", size: [21, 5, 16], position: [0, 224, 0], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "battery_lipo", sku: null, label: "Avionics LiPo", role: "power", size: [44, 20, 24], position: [0, 178, 0], rotation: [0, 0, 0], notes: "" },
  ];
  const shapes: FreeformShape[] = [
    {
      id: "nosecone",
      kind: "revolve",
      label: "Ogive Nose Cone",
      group: "airframe",
      materialRole: "accent",
      colorToken: "crimson",
      position: [0, 325, 0],
      rotation: [0, 0, 0],
      size: [56, 94, 56],
      profile: [
        [0.5, -0.5],
        [0.44, -0.2],
        [0.28, 0.18],
        [0.08, 0.45],
        [0.01, 0.5],
      ],
    },
    { id: "body_tube", kind: "cylinder", label: "Main Airframe Tube", group: "airframe", materialRole: "body", colorToken: "pearl", position: [0, 164, 0], rotation: [0, 0, 0], size: [56, 232, 56] },
    { id: "avionics_ring", kind: "cylinder", label: "Avionics Coupler Band", group: "airframe", materialRole: "dark", colorToken: "carbon", position: [0, 210, 0], rotation: [0, 0, 0], size: [58, 22, 58] },
    { id: "nozzle", kind: "cone", label: "Engine Bell Nozzle", group: "propulsion", materialRole: "metal", colorToken: "dark", position: [0, 28, 0], rotation: [0, 0, 0], size: [46, 48, 46] },
    {
      id: "fin",
      kind: "extrude",
      label: "Swept Stabilizer Fin",
      group: "fins",
      materialRole: "accent",
      colorToken: "crimson",
      position: [50, 62, 0],
      rotation: [0, 0, 0],
      size: [48, 92, 5],
      array: { type: "polar", count: 4, radius: 48, axis: "y" },
      profile: [
        [-22, -46],
        [24, -46],
        [-4, 46],
        [-22, 46],
      ],
      depth: 5,
    },
  ];
  const fixed = validateAndFixShapes(shapes, { family: "rocket" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: `${brief.object_name} — Revolved ogive nose cone, cylindrical airframe, avionics ring, 4 swept polar fins, and engine bell nozzle.`,
    units: "mm",
    family: "rocket",
    variant: "rocket_model",
    styleKeywords: brief.style_keywords,
    assumptions: ["Concept model. Sizes are approximate — verify center-of-pressure stability."],
    openQuestions: ["Add a recovery parachute bay section?"],
    parts,
    connections: [{ from: "imu", to: "fc", type: "wire", note: "" }, { from: "battery", to: "fc", type: "wire", note: "" }],
    animations: [],
    shapes: fixed.shapes,
  };
}

function buildRobotArm(brief: DesignBrief): DesignSpec {
  const parts: SpecPart[] = [
    { id: "base", libraryKey: "cylinder", sku: null, label: "Turntable Base", role: "structure", generic: true, size: [100, 18, 100], position: [0, 9, 0], rotation: [0, 0, 0], notes: "" },
    { id: "servo_waist", libraryKey: "sg90_servo", sku: null, label: "Waist Servo", role: "actuator", size: [32, 28, 12], position: [0, 32, 0], rotation: [0, 0, 0], notes: "" },
    { id: "servo_shoulder", libraryKey: "sg90_servo", sku: null, label: "Shoulder Servo", role: "actuator", size: [32, 28, 12], position: [0, 44, 14], rotation: [0, 90, 0], notes: "" },
    { id: "servo_elbow", libraryKey: "sg90_servo", sku: null, label: "Elbow Servo", role: "actuator", size: [32, 28, 12], position: [0, 138, 0], rotation: [0, 0, 0], notes: "" },
    { id: "servo_wrist", libraryKey: "sg90_servo", sku: null, label: "Wrist Servo", role: "actuator", size: [26, 22, 10], position: [86, 138, 0], rotation: [0, 0, 0], notes: "" },
    { id: "gripper", libraryKey: "gripper", sku: null, label: "Parallel Jaw Gripper", role: "actuator", generic: true, size: [48, 22, 38], position: [106, 138, 0], rotation: [0, 90, 0], notes: "" },
    { id: "mcu", libraryKey: "arduino_uno", sku: null, label: "Arduino Uno", role: "controller", size: [69, 14, 53], position: [-84, 8, -14], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "battery_box", sku: null, label: "6V Servo Pack", role: "power", generic: true, size: [62, 20, 34], position: [-84, 10, 34], rotation: [0, 0, 0], notes: "" },
  ];
  const shapes: FreeformShape[] = [
    { id: "link1_beam", kind: "box", label: "Tapered Lower Arm Beam", group: "arm", materialRole: "body", colorToken: "amber", position: [0, 92, 0], rotation: [0, 0, 0], size: [20, 96, 22] },
    { id: "link2_beam", kind: "box", label: "Upper Forearm Beam", group: "arm", materialRole: "body", colorToken: "silver", position: [44, 138, 0], rotation: [0, 0, 0], size: [86, 18, 20] },
    { id: "waist_collar", kind: "cylinder", label: "Bearing Collar", group: "arm", materialRole: "metal", colorToken: "metal", position: [0, 22, 0], rotation: [0, 0, 0], size: [74, 8, 74] },
  ];
  const fixed = validateAndFixShapes(shapes, { family: "robot_arm" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: `${brief.object_name} — 4-servo desktop robotic arm with bearing turntable, rigid arm links, parallel jaw gripper, Arduino Uno, and battery pack.`,
    units: "mm",
    family: "robot_arm",
    variant: "arm_4dof",
    styleKeywords: brief.style_keywords,
    assumptions: ["Concept model. Sizes are approximate."],
    openQuestions: ["Upgrade SG90 servos to MG996R for heavier payloads?"],
    parts,
    connections: [
      { from: "servo_waist", to: "base", type: "screw", note: "" },
      { from: "servo_shoulder", to: "servo_waist", type: "screw", note: "" },
      { from: "servo_elbow", to: "servo_shoulder", type: "screw", note: "" },
      { from: "servo_wrist", to: "servo_elbow", type: "screw", note: "" },
      { from: "gripper", to: "servo_wrist", type: "screw", note: "" },
      { from: "battery", to: "mcu", type: "wire", note: "" },
    ],
    animations: [{ id: "arm_wave", label: "Wave arm", targets: ["servo_wrist", "gripper"], kind: "oscillate", axis: "z", speed: 1.0 }],
    shapes: fixed.shapes,
  };
}

function buildBoat(brief: DesignBrief): DesignSpec {
  const parts: SpecPart[] = [
    { id: "motor", libraryKey: "motor_brushless", sku: null, label: "Thruster Motor", role: "actuator", size: [28, 30, 28], position: [-102, 76, 0], rotation: [0, 0, 90], notes: "" },
    { id: "prop", libraryKey: "propeller", sku: null, label: "Airboat Propeller", role: "actuator", size: [112, 10, 112], position: [-116, 76, 0], rotation: [0, 0, 90], notes: "" },
    { id: "esc", libraryKey: "esc_single", sku: null, label: "Brushless ESC", role: "driver", size: [28, 6, 14], position: [-10, 26, 0], rotation: [0, 0, 0], notes: "" },
    { id: "rx", libraryKey: "receiver", sku: null, label: "Radio Receiver", role: "controller", size: [18, 4, 12], position: [34, 30, 14], rotation: [0, 0, 0], notes: "" },
    { id: "battery", libraryKey: "battery_lipo", sku: null, label: "3S LiPo Pack", role: "power", size: [76, 26, 36], position: [28, 28, -10], rotation: [0, 0, 0], notes: "" },
  ];
  const shapes: FreeformShape[] = [
    {
      id: "hull",
      kind: "extrude",
      label: "Pointed Boat Hull",
      group: "hull",
      materialRole: "body",
      colorToken: "teal",
      position: [0, 14, 0],
      rotation: [90, 0, 0],
      size: [280, 134, 28],
      profile: [
        [-140, -64],
        [72, -66],
        [140, 0],
        [72, 66],
        [-140, 64],
      ],
      depth: 28,
    },
    { id: "cabin", kind: "box", label: "Wheelhouse Cabin", group: "cabin", materialRole: "body", colorToken: "pearl", position: [32, 46, 0], rotation: [0, 0, 0], size: [92, 38, 72] },
    { id: "windshield", kind: "box", label: "Cabin Glass", group: "cabin", materialRole: "glass", colorToken: "glass", position: [80, 48, 0], rotation: [0, 0, 18], size: [6, 24, 62] },
    { id: "pylon", kind: "box", label: "Rear Thruster Pylon", group: "drive", materialRole: "dark", colorToken: "carbon", position: [-96, 52, 0], rotation: [0, 0, 0], size: [22, 58, 20] },
    { id: "rudder", kind: "box", label: "Steering Air Rudder", group: "drive", materialRole: "accent", colorToken: "crimson", position: [-136, 68, 0], rotation: [0, 0, 0], size: [26, 66, 5] },
  ];
  const fixed = validateAndFixShapes(shapes, { family: "boat" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: `${brief.object_name} — Pointed extruded boat hull with wheelhouse cabin, elevated thruster fan pylon, steering rudder, LiPo battery, and radio link.`,
    units: "mm",
    family: "boat",
    variant: "airboat",
    styleKeywords: brief.style_keywords,
    assumptions: ["Concept airboat hull. Sizes are approximate."],
    openQuestions: ["Add a protective fan shroud ring?"],
    parts,
    connections: [
      { from: "prop", to: "motor", type: "bolt", note: "" },
      { from: "motor", to: "esc", type: "solder", note: "" },
      { from: "battery", to: "esc", type: "wire", note: "" },
      { from: "esc", to: "rx", type: "wire", note: "" },
    ],
    animations: [
      { id: "thrust", label: "Spin thruster", targets: ["prop"], kind: "rotate", axis: "x", speed: 6.0 },
    ],
    shapes: fixed.shapes,
  };
}

export const MECHANICAL_VARIANTS: VariantDescriptor[] = [
  { id: "aircraft", family: "aircraft", label: "Aeroplane / Aircraft", description: "Revolved fuselage, swept wing, cockpit, tailplane, fin, landing gear.", match: () => true, build: (b) => ({ spec: buildAircraft(b), extrasApplied: [] }) },
  { id: "bionic_hand", family: "hand", label: "Bionic Hand (5-finger)", description: "Sculpted palm, 5 articulated fingers, wrist cuff, forearm servo bay.", match: () => true, build: (b) => ({ spec: buildBionicHand(b), extrasApplied: [] }) },
  { id: "quadruped_dog", family: "quadruped", label: "Quadruped Dog Robot", description: "4-legged walking dog robot with head sensor, thighs, shins, paws.", match: () => true, build: (b) => ({ spec: buildQuadrupedDog(b), extrasApplied: [] }) },
  { id: "humanoid_biped", family: "humanoid", label: "Humanoid Biped Robot", description: "Head, visor, chest torso, pelvis, symmetric arms, legs, flat feet.", match: () => true, build: (b) => ({ spec: buildHumanoid(b), extrasApplied: [] }) },
  { id: "tank_rover", family: "tank_rover", label: "Tank / Rover", description: "Armored tracked tank with turret or dual-deck 4WD rover.", match: () => true, build: (b) => ({ spec: buildTankRover(b), extrasApplied: [] }) },
  { id: "rocket_model", family: "rocket", label: "Model Rocket", description: "Revolved nosecone, body tube, polar swept fins, engine bell.", match: () => true, build: (b) => ({ spec: buildRocket(b), extrasApplied: [] }) },
  { id: "arm_4dof", family: "robot_arm", label: "4-DOF Robot Arm", description: "Turntable base, 4 servo joints, rigid beams, parallel jaw gripper.", match: () => true, build: (b) => ({ spec: buildRobotArm(b), extrasApplied: [] }) },
  { id: "airboat", family: "boat", label: "RC Airboat", description: "Extruded hull, wheelhouse cabin, elevated thruster, rudder.", match: () => true, build: (b) => ({ spec: buildBoat(b), extrasApplied: [] }) },
];
