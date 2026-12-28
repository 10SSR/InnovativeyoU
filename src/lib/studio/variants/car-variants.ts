import type { DesignBrief } from "../brief";
import type { DesignSpec, SpecAnimation, SpecConnection, SpecPart } from "../spec-schema";
import { validateAndFixShapes, type FreeformShape } from "../spec-v2";
import { buildExtraShapes } from "./extras";
import type { ExtraKind, VariantDescriptor } from "./types";

interface CarVariantParams {
  id: string;
  label: string;
  summary: string;
  lengthMm: number;
  widthMm: number;
  rideHeightMm: number;
  bodyHeightMm: number;
  cabinHeightMm: number;
  cabinLenRatio: number;
  cabinOffsetRatio: number;
  frontWheelDia: number;
  rearWheelDia: number;
  wheelWidthF: number;
  wheelWidthR: number;
  colorToken: string;
  profile: Array<[number, number]>;
  extras: ExtraKind[];
  hasSideBlades?: boolean;
  hasWideRearHaunches?: boolean;
  hasCargoBed?: boolean;
  hasTallTwinFins?: boolean;
  hasTurbineNose?: boolean;
  hasOpenWheelWings?: boolean;
}

function buildCarSpecFromParams(p: CarVariantParams, brief: DesignBrief): {
  spec: DesignSpec;
  extrasApplied: ExtraKind[];
} {
  const len = p.lengthMm;
  const wid = p.widthMm;
  const rh = p.rideHeightMm;
  const wbHalf = len * 0.31;
  const trackF = wid / 2 + p.wheelWidthF / 2 - 2;
  const trackR = wid / 2 + p.wheelWidthR / 2 - 1 + (p.hasWideRearHaunches ? 8 : 0);

  // Strict electronics + mechanical layer (catalogue parts)
  const parts: SpecPart[] = [
    {
      id: "chassis",
      libraryKey: "chassis_plate",
      sku: null,
      label: "Main Chassis Floor",
      role: "structure",
      generic: true,
      size: [Math.round(len * 0.88), 5, Math.round(wid * 0.78)],
      position: [0, rh, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "wheel_fl",
      libraryKey: "wheel",
      sku: null,
      label: "Front-Left Wheel",
      role: "actuator",
      size: [p.wheelWidthF, p.frontWheelDia, p.frontWheelDia],
      position: [wbHalf, p.frontWheelDia / 2, -trackF],
      rotation: [0, 90, 0],
      notes: "",
    },
    {
      id: "wheel_fr",
      libraryKey: "wheel",
      sku: null,
      label: "Front-Right Wheel",
      role: "actuator",
      size: [p.wheelWidthF, p.frontWheelDia, p.frontWheelDia],
      position: [wbHalf, p.frontWheelDia / 2, trackF],
      rotation: [0, 90, 0],
      notes: "",
    },
    {
      id: "wheel_rl",
      libraryKey: "wheel",
      sku: null,
      label: "Rear-Left Wheel",
      role: "actuator",
      size: [p.wheelWidthR, p.rearWheelDia, p.rearWheelDia],
      position: [-wbHalf, p.rearWheelDia / 2, -trackR],
      rotation: [0, 90, 0],
      notes: "",
    },
    {
      id: "wheel_rr",
      libraryKey: "wheel",
      sku: null,
      label: "Rear-Right Wheel",
      role: "actuator",
      size: [p.wheelWidthR, p.rearWheelDia, p.rearWheelDia],
      position: [-wbHalf, p.rearWheelDia / 2, trackR],
      rotation: [0, 90, 0],
      notes: "",
    },
    {
      id: "motor",
      libraryKey: "n20_motor",
      sku: null,
      label: "Drive Motor",
      role: "actuator",
      size: [34, 14, 14],
      position: [-wbHalf * 0.55, rh + 10, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "mcu",
      libraryKey: "esp32_devkit",
      sku: null,
      label: "ESP32 Receiver / Controller",
      role: "controller",
      size: [52, 12, 28],
      position: [wbHalf * 0.42, rh + 9, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "battery",
      libraryKey: "holder_18650",
      sku: null,
      label: "18650 Battery Pack",
      role: "power",
      size: [76, 21, 22],
      position: [0, rh + 13, 0],
      rotation: [0, 0, 0],
      notes: "",
    },
    {
      id: "driver",
      libraryKey: "l298n",
      sku: null,
      label: "L298N Motor Driver",
      role: "driver",
      size: [43, 24, 43],
      position: [-wbHalf * 0.24, rh + 15, 0],
      rotation: [0, 0, 0],
      notes: "Dual H-bridge so motors never draw current from the MCU.",
    },
    {
      id: "power_switch",
      libraryKey: "toggle_switch",
      sku: null,
      label: "Power Switch",
      role: "power",
      generic: true,
      size: [14, 12, 10],
      position: [-wbHalf * 0.72, rh + 10, wid * 0.24],
      rotation: [0, 0, 0],
      notes: "Inline battery cutoff switch.",
    },
  ];

  // Freeform body shapes layer (original silhouette, zero brand logos!)
  const shapes: FreeformShape[] = [
    {
      id: "body_shell",
      kind: "extrude",
      label: `${p.label} Body Profile`,
      group: "body",
      materialRole: "body",
      colorToken: p.colorToken,
      position: [0, rh + p.bodyHeightMm / 2, 0],
      rotation: [0, 0, 0],
      size: [len, p.bodyHeightMm, wid],
      profile: p.profile,
      depth: wid,
    },
    {
      id: "cabin_glass",
      kind: "extrude",
      label: "Cabin Greenhouse",
      group: "cabin",
      materialRole: "glass",
      colorToken: "glass",
      position: [len * p.cabinOffsetRatio, rh + p.bodyHeightMm + p.cabinHeightMm * 0.42, 0],
      rotation: [0, 0, 0],
      size: [len * p.cabinLenRatio, p.cabinHeightMm, wid * 0.72],
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.24, 0.5],
        [-0.36, 0.5],
      ],
      depth: wid * 0.72,
    },
  ];

  if (p.hasSideBlades) {
    shapes.push({
      id: "side_blade",
      kind: "extrude",
      label: "Sculpted Side Intake Blade",
      group: "style",
      materialRole: "dark",
      colorToken: "dark",
      position: [-len * 0.14, rh + p.bodyHeightMm * 0.58, wid * 0.5 + 3],
      rotation: [0, 0, 0],
      size: [len * 0.24, p.bodyHeightMm * 0.72, 8],
      mirrorX: true,
      profile: [
        [-0.45, -0.5],
        [0.5, -0.5],
        [0.32, 0.5],
        [-0.5, 0.45],
      ],
      depth: 8,
    });
  }

  if (p.hasWideRearHaunches) {
    shapes.push({
      id: "rear_haunch",
      kind: "box",
      label: "Wide Rear Haunch",
      group: "style",
      materialRole: "body",
      colorToken: p.colorToken,
      position: [-len * 0.28, rh + p.bodyHeightMm * 0.52, wid * 0.54],
      rotation: [0, 0, 0],
      size: [len * 0.34, p.bodyHeightMm * 0.65, 14],
      mirrorX: true,
    });
  }

  if (p.hasTallTwinFins) {
    shapes.push(
      {
        id: "twin_fin",
        kind: "extrude",
        label: "Tall Swept Tail Fin",
        group: "style",
        materialRole: "body",
        colorToken: "stealth",
        position: [-len * 0.36, rh + p.bodyHeightMm + 30, wid * 0.38],
        rotation: [0, 0, 0],
        size: [92, 62, 6],
        mirrorX: true,
        profile: [
          [-0.5, -0.5],
          [0.5, -0.5],
          [-0.1, 0.5],
          [-0.5, 0.3],
        ],
        depth: 6,
      },
      {
        id: "rear_thruster",
        kind: "cylinder",
        label: "Rear Jet Exhaust Ring",
        group: "style",
        materialRole: "metal",
        colorToken: "metal",
        position: [-len * 0.51, rh + p.bodyHeightMm * 0.45, 0],
        rotation: [0, 0, 90],
        size: [28, 22, 28],
      }
    );
  }

  if (p.hasTurbineNose) {
    shapes.push({
      id: "nose_intake",
      kind: "cone",
      label: "Jet Intake Nose Cone",
      group: "style",
      materialRole: "dark",
      colorToken: "stealth",
      position: [len * 0.48, rh + p.bodyHeightMm * 0.42, 0],
      rotation: [0, 0, -90],
      size: [30, 56, 30],
    });
  }

  if (p.hasCargoBed) {
    shapes.push(
      {
        id: "bed_wall",
        kind: "box",
        label: "Pickup Cargo Bed Wall",
        group: "cargo",
        materialRole: "body",
        colorToken: p.colorToken,
        position: [-len * 0.25, rh + p.bodyHeightMm + 16, wid * 0.46],
        rotation: [0, 0, 0],
        size: [len * 0.44, 28, 8],
        mirrorX: true,
      },
      {
        id: "tailgate",
        kind: "box",
        label: "Pickup Tailgate",
        group: "cargo",
        materialRole: "body",
        colorToken: p.colorToken,
        position: [-len * 0.48, rh + p.bodyHeightMm + 16, 0],
        rotation: [0, 0, 0],
        size: [8, 28, wid * 0.94],
      }
    );
  }

  if (p.hasOpenWheelWings) {
    shapes.push(
      {
        id: "f1_front_wing",
        kind: "box",
        label: "Low Open-Wheel Front Wing",
        group: "aero",
        materialRole: "dark",
        colorToken: "carbon",
        position: [len * 0.52, rh * 0.85, 0],
        rotation: [0, 0, 0],
        size: [34, 5, wid * 1.55],
      },
      {
        id: "f1_rear_wing",
        kind: "box",
        label: "Elevated Rear Wing",
        group: "aero",
        materialRole: "body",
        colorToken: p.colorToken,
        position: [-len * 0.48, rh + 54, 0],
        rotation: [0, 0, -6],
        size: [30, 5, wid * 1.25],
      }
    );
  }

  for (const ex of p.extras) {
    shapes.push(
      ...buildExtraShapes(ex, {
        lengthMm: len,
        widthMm: wid,
        topY: rh + p.bodyHeightMm + p.cabinHeightMm * 0.55,
        colorToken: p.colorToken,
      })
    );
  }

  const fixed = validateAndFixShapes(shapes, { family: "car" });

  const connections: SpecConnection[] = [
    { from: "wheel_fl", to: "chassis", type: "hinge", note: "Front axle hub" },
    { from: "wheel_fr", to: "chassis", type: "hinge", note: "Front axle hub" },
    { from: "wheel_rl", to: "chassis", type: "hinge", note: "Rear drive hub" },
    { from: "wheel_rr", to: "chassis", type: "hinge", note: "Rear drive hub" },
    { from: "motor", to: "chassis", type: "screw", note: "Rear motor mount" },
    { from: "mcu", to: "chassis", type: "screw", note: "Standoffs" },
    { from: "battery", to: "chassis", type: "clip", note: "Battery strap" },
    { from: "motor", to: "mcu", type: "wire", note: "Drive leads" },
    { from: "battery", to: "mcu", type: "wire", note: "Main power" },
  ];

  const animations: SpecAnimation[] = [
    {
      id: "spin_wheels",
      label: "Spin wheels",
      targets: ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"],
      kind: "rotate",
      axis: "z",
      speed: 2.5,
    },
  ];

  return {
    extrasApplied: p.extras,
    spec: {
      specVersion: 1,
      title: brief.object_name.slice(0, 64),
      summary: `${brief.object_name} — ${p.summary} Original concept silhouette with no brand logos.`,
      units: "mm",
      family: "car",
      variant: p.id,
      styleKeywords: brief.style_keywords,
      assumptions: [
        `Original concept silhouette (${p.label}) — no brand logos or trademarks.`,
        "Concept model. Sizes are approximate — verify datasheets before fabrication.",
        ...fixed.issues.filter((i) => i.severity === "FIXED").map((i) => i.message).slice(0, 3),
      ],
      openQuestions: [
        "Want to add a front steering servo rack?",
        "Want to widen the stance or change spoiler style?",
      ],
      parts,
      connections,
      animations,
      shapes: fixed.shapes,
    },
  };
}

const CAR_CONFIGS: Array<{
  params: CarVariantParams;
  match: (b: DesignBrief) => boolean;
}> = [
  {
    match: (b) => /batmobile|dark[\s-]*hero|gothic|twin-tail-fins/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "dark_hero_gt",
      label: "Dark-Hero GT",
      summary: "Extra-long low jet-nose body with tall swept twin tail fins, recessed canopy, turbine exhaust, and wide rear slicks.",
      lengthMm: 340,
      widthMm: 132,
      rideHeightMm: 14,
      bodyHeightMm: 30,
      cabinHeightMm: 22,
      cabinLenRatio: 0.34,
      cabinOffsetRatio: -0.06,
      frontWheelDia: 52,
      rearWheelDia: 68,
      wheelWidthF: 24,
      wheelWidthR: 34,
      colorToken: "stealth",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.44, 0.1],
        [0.05, 0.5],
        [-0.36, 0.5],
        [-0.5, 0.2],
      ],
      extras: ["skirt", "light_bar"],
      hasTallTwinFins: true,
      hasTurbineNose: true,
      hasWideRearHaunches: true,
    },
  },
  {
    match: (b) => /r8|audi|mid[\s-]*engine|side[\s-]*blades/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "mid_engine_coupe",
      label: "Mid-Engine Coupe",
      summary: "Compact sculpted mid-engine coupe with wide rear haunches, vertical side intake blades, and sweeping low greenhouse.",
      lengthMm: 256,
      widthMm: 126,
      rideHeightMm: 14,
      bodyHeightMm: 34,
      cabinHeightMm: 26,
      cabinLenRatio: 0.44,
      cabinOffsetRatio: 0.06,
      frontWheelDia: 50,
      rearWheelDia: 54,
      wheelWidthF: 22,
      wheelWidthR: 28,
      colorToken: "silver",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.46, 0.16],
        [0.12, 0.5],
        [-0.28, 0.5],
        [-0.48, 0.24],
      ],
      extras: ["vent", "light_bar", "bumper"],
      hasSideBlades: true,
      hasWideRearHaunches: true,
    },
  },
  {
    match: (b) => /f1|f-1|formula|open[\s-]*wheel/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "formula_open_wheel",
      label: "Open-Wheel Formula",
      summary: "Ultra-narrow open-wheel formula chassis with wide front splitter wing, elevated rear wing, and exposed tires.",
      lengthMm: 285,
      widthMm: 78,
      rideHeightMm: 12,
      bodyHeightMm: 28,
      cabinHeightMm: 22,
      cabinLenRatio: 0.28,
      cabinOffsetRatio: -0.02,
      frontWheelDia: 54,
      rearWheelDia: 58,
      wheelWidthF: 26,
      wheelWidthR: 32,
      colorToken: "crimson",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.42, 0.0],
        [-0.1, 0.5],
        [-0.44, 0.45],
        [-0.5, 0.1],
      ],
      extras: ["scoop"],
      hasOpenWheelWings: true,
    },
  },
  {
    match: (b) => /supercar|hypercar|ferrari|lamborghini|bugatti|mclaren|wedge/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "supercar_wedge",
      label: "Supercar Wedge",
      summary: "Razor-low wedge body with cab-forward profile, deep rear diffuser, and aerodynamic rear wing.",
      lengthMm: 274,
      widthMm: 128,
      rideHeightMm: 12,
      bodyHeightMm: 28,
      cabinHeightMm: 24,
      cabinLenRatio: 0.42,
      cabinOffsetRatio: 0.08,
      frontWheelDia: 50,
      rearWheelDia: 56,
      wheelWidthF: 22,
      wheelWidthR: 30,
      colorToken: "crimson",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, -0.1],
        [0.08, 0.5],
        [-0.44, 0.5],
        [-0.5, 0.22],
      ],
      extras: ["spoiler", "skirt", "vent"],
    },
  },
  {
    match: (b) => /pickup|truck|cybertruck/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "pickup_truck",
      label: "Pickup Truck",
      summary: "High-clearance utility pickup with upright crew cab, open rear cargo bed, tailgate, and chunky tires.",
      lengthMm: 292,
      widthMm: 124,
      rideHeightMm: 28,
      bodyHeightMm: 38,
      cabinHeightMm: 44,
      cabinLenRatio: 0.34,
      cabinOffsetRatio: 0.14,
      frontWheelDia: 68,
      rearWheelDia: 68,
      wheelWidthF: 28,
      wheelWidthR: 28,
      colorToken: "cobalt",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.42],
        [-0.5, 0.42],
      ],
      extras: ["bumper", "light_bar"],
      hasCargoBed: true,
    },
  },
  {
    match: (b) => /muscle|mustang|dodge|challenger|camaro|corvette/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "muscle_car",
      label: "Muscle Fastback",
      summary: "Long flat hood with air scoop, fastback roofline, wide rear track, and lip spoiler.",
      lengthMm: 278,
      widthMm: 118,
      rideHeightMm: 16,
      bodyHeightMm: 38,
      cabinHeightMm: 28,
      cabinLenRatio: 0.42,
      cabinOffsetRatio: -0.06,
      frontWheelDia: 54,
      rearWheelDia: 58,
      wheelWidthF: 22,
      wheelWidthR: 28,
      colorToken: "amber",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.4],
        [-0.48, 0.4],
        [-0.5, 0.1],
      ],
      extras: ["scoop", "spoiler", "bumper"],
      hasWideRearHaunches: true,
    },
  },
  {
    match: (b) => /\bsuv\b|jeep|offroad/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "suv",
      label: "SUV Explorer",
      summary: "Tall upright SUV body with elevated ground clearance, long flat roofline, and chunky all-terrain wheels.",
      lengthMm: 266,
      widthMm: 122,
      rideHeightMm: 28,
      bodyHeightMm: 42,
      cabinHeightMm: 46,
      cabinLenRatio: 0.64,
      cabinOffsetRatio: -0.08,
      frontWheelDia: 66,
      rearWheelDia: 66,
      wheelWidthF: 28,
      wheelWidthR: 28,
      colorToken: "teal",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.5, 0.45],
        [-0.5, 0.45],
      ],
      extras: ["bumper", "light_bar"],
    },
  },
  {
    match: (b) => /rally/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "rally",
      label: "Rally Widebody",
      summary: "Compact widebody rally hatch with roof scoop, tall rear wing, and auxiliary light bar.",
      lengthMm: 238,
      widthMm: 118,
      rideHeightMm: 22,
      bodyHeightMm: 36,
      cabinHeightMm: 34,
      cabinLenRatio: 0.56,
      cabinOffsetRatio: -0.06,
      frontWheelDia: 58,
      rearWheelDia: 58,
      wheelWidthF: 26,
      wheelWidthR: 26,
      colorToken: "cobalt",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.48, 0.4],
        [-0.48, 0.4],
      ],
      extras: ["scoop", "spoiler", "light_bar"],
    },
  },
  {
    match: (b) => /hatchback/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "hatchback",
      label: "Compact Hatchback",
      summary: "Short-wheelbase hatchback with tall rear cargo roof and compact city stance.",
      lengthMm: 214,
      widthMm: 106,
      rideHeightMm: 18,
      bodyHeightMm: 34,
      cabinHeightMm: 34,
      cabinLenRatio: 0.62,
      cabinOffsetRatio: -0.1,
      frontWheelDia: 48,
      rearWheelDia: 48,
      wheelWidthF: 20,
      wheelWidthR: 20,
      colorToken: "pearl",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.48, 0.4],
        [-0.5, 0.4],
      ],
      extras: ["bumper"],
    },
  },
  {
    match: (b) => /sedan/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    params: {
      id: "sedan",
      label: "Touring Sedan",
      summary: "Balanced 3-box sedan profile with trunk deck, full cabin, and front/rear bumpers.",
      lengthMm: 248,
      widthMm: 108,
      rideHeightMm: 16,
      bodyHeightMm: 34,
      cabinHeightMm: 30,
      cabinLenRatio: 0.48,
      cabinOffsetRatio: -0.02,
      frontWheelDia: 50,
      rearWheelDia: 50,
      wheelWidthF: 20,
      wheelWidthR: 20,
      colorToken: "silver",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.48, 0.35],
        [-0.48, 0.35],
      ],
      extras: ["bumper"],
    },
  },
  {
    match: () => true,
    params: {
      id: "rc_classic",
      label: "Classic RC Touring Car",
      summary: "Balanced RC touring car silhouette with sculpted body shell, compact rear spoiler, and four grip tires.",
      lengthMm: 228,
      widthMm: 104,
      rideHeightMm: 16,
      bodyHeightMm: 32,
      cabinHeightMm: 26,
      cabinLenRatio: 0.44,
      cabinOffsetRatio: -0.04,
      frontWheelDia: 52,
      rearWheelDia: 52,
      wheelWidthF: 22,
      wheelWidthR: 24,
      colorToken: "teal",
      profile: [
        [-0.5, -0.5],
        [0.5, -0.5],
        [0.45, 0.32],
        [-0.45, 0.32],
      ],
      extras: ["spoiler"],
    },
  },
];

export const CAR_VARIANTS: VariantDescriptor[] = CAR_CONFIGS.map((cfg) => ({
  id: cfg.params.id,
  family: "car",
  label: cfg.params.label,
  description: cfg.params.summary,
  match: cfg.match,
  build: (brief) => buildCarSpecFromParams(cfg.params, brief),
}));
