import type { FreeformShape } from "../spec-v2";
import type { ExtraDescriptor, ExtraKind } from "./types";

/**
 * Single source of truth for EVERY Enhance extra, strictly scoped by object family.
 * - Car parts (spoiler, skirt, scoop) are allowed ONLY on `car`.
 * - Every extra declares `mountsOn` (structural parent groups, NEVER another extra).
 * - Unknown/freeform families receive ONLY neutral `structural_brace` details.
 */
export const EXTRAS_CATALOG: Record<ExtraKind, ExtraDescriptor> = {
  // ---- Car-only aero extras ----
  spoiler: {
    kind: "spoiler",
    label: "Rear Spoiler Wing",
    allowedFamilies: ["car"],
    mountsOn: ["body", "cabin"],
    maxCount: 1,
    symmetric: true,
    keywords: ["spoiler", "wing", "aero", "downforce", "race", "rear"],
    defaultReason: "Adds rear aerodynamic downforce matching the car body.",
  },
  skirt: {
    kind: "skirt",
    label: "Side Aero Skirts",
    allowedFamilies: ["car"],
    mountsOn: ["body"],
    maxCount: 1,
    symmetric: true,
    keywords: ["skirt", "side", "aero", "ground", "stance"],
    defaultReason: "Frames the lower rocker profile between front and rear wheels.",
  },
  scoop: {
    kind: "scoop",
    label: "Roof Air Scoop",
    allowedFamilies: ["car"],
    mountsOn: ["body", "cabin"],
    maxCount: 1,
    keywords: ["scoop", "intake", "roof", "cooling", "aero"],
    defaultReason: "Provides realistic cooling intake styling on the upper cabin.",
  },
  bumper: {
    kind: "bumper",
    label: "Front Bumper Bar",
    allowedFamilies: ["car", "tank_rover"],
    mountsOn: ["body", "chassis"],
    maxCount: 1,
    symmetric: true,
    keywords: ["bumper", "front", "guard", "protection", "crash"],
    defaultReason: "Protects the front chassis nose during impacts.",
  },
  fin: {
    kind: "fin",
    label: "Vertical Tail Fins",
    allowedFamilies: ["car", "aircraft", "rocket"],
    mountsOn: ["body", "fuselage", "tail", "airframe"],
    maxCount: 1,
    symmetric: true,
    keywords: ["fin", "tail", "stabilizer", "aero"],
    defaultReason: "Improves directional stability and silhouette detail.",
  },

  // ---- Tank-only / armored vehicle extras ----
  reactive_armor: {
    kind: "reactive_armor",
    label: "Reactive Armor Tiles",
    allowedFamilies: ["tank"],
    mountsOn: ["hull", "turret"],
    maxCount: 1,
    symmetric: true,
    keywords: ["armor", "armour", "era", "reactive", "tile", "protection", "detail"],
    defaultReason: "Adds angled ERA armor brick blocks on the front glacis and turret cheeks.",
  },
  tank_side_skirts: {
    kind: "tank_side_skirts",
    label: "Armored Track Side Skirts",
    allowedFamilies: ["tank"],
    mountsOn: ["hull", "drive"],
    maxCount: 1,
    symmetric: true,
    keywords: ["track", "tracks", "skirt", "armor", "armour", "side", "fender"],
    defaultReason: "Shields the upper road wheels and track run with segmented armored panels.",
  },
  smoke_launchers: {
    kind: "smoke_launchers",
    label: "Turret Smoke Launchers",
    allowedFamilies: ["tank"],
    allowedVariants: ["tank_mbt", "tank_ww2", "tank_light_recon"],
    mountsOn: ["turret"],
    maxCount: 1,
    symmetric: true,
    keywords: ["smoke", "launcher", "turret", "countermeasure", "detail"],
    defaultReason: "Mounts angled multi-tube smoke dischargers symmetrically on the turret cheeks.",
  },
  commander_cupola: {
    kind: "commander_cupola",
    label: "Commander Cupola & Optics",
    allowedFamilies: ["tank"],
    mountsOn: ["turret"],
    maxCount: 1,
    keywords: ["cupola", "turret", "hatch", "optics", "sight", "periscope", "detail"],
    defaultReason: "Adds a raised armored cupola ring and sight housing on the turret roof.",
  },
  spare_tracks: {
    kind: "spare_tracks",
    label: "Spare Track Links",
    allowedFamilies: ["tank"],
    mountsOn: ["hull"],
    maxCount: 1,
    symmetric: true,
    keywords: ["track", "tracks", "spare", "link", "field", "armor", "armour"],
    defaultReason: "Stows replacement track link blocks neatly along the armored hull.",
  },
  tow_hooks: {
    kind: "tow_hooks",
    label: "Front Tow Hooks",
    allowedFamilies: ["tank", "tank_rover"],
    mountsOn: ["hull", "chassis"],
    maxCount: 1,
    symmetric: true,
    keywords: ["tow", "hook", "shackle", "recovery", "hull", "front"],
    defaultReason: "Adds twin recovery shackles on the lower front glacis.",
  },
  searchlight: {
    kind: "searchlight",
    label: "Armored Searchlight",
    allowedFamilies: ["tank", "tank_rover", "boat"],
    mountsOn: ["turret", "hull", "cabin"],
    maxCount: 1,
    keywords: ["light", "lights", "searchlight", "lamp", "night", "optics"],
    defaultReason: "Provides a directional night-operations spotlight on the turret/cabin.",
  },

  // ---- Drone-specific extras ----
  prop_guards: {
    kind: "prop_guards",
    label: "Propeller Guard Arcs",
    allowedFamilies: ["drone"],
    mountsOn: ["frame"],
    maxCount: 1,
    symmetric: true,
    keywords: ["prop", "guard", "safety", "protect", "indoor"],
    defaultReason: "Shields rotating propellers against accidental wall or finger contact.",
  },
  landing_skids: {
    kind: "landing_skids",
    label: "Landing Skids",
    allowedFamilies: ["drone"],
    mountsOn: ["frame"],
    maxCount: 1,
    symmetric: true,
    keywords: ["skid", "landing", "gear", "legs", "bottom", "stand"],
    defaultReason: "Raises the battery and frame safely clear of uneven ground on landing.",
  },
  camera_mount: {
    kind: "camera_mount",
    label: "Front Camera Pod",
    allowedFamilies: ["drone", "aircraft", "tank_rover", "hexapod"],
    mountsOn: ["frame", "fuselage", "hull", "chassis"],
    maxCount: 1,
    keywords: ["camera", "gimbal", "fpv", "pod", "vision", "sensor"],
    defaultReason: "Adds a forward-facing optical payload mount for FPV or inspection.",
  },

  // ---- Aircraft-specific extras ----
  underwing_pods: {
    kind: "underwing_pods",
    label: "Underwing Sensor Pods",
    allowedFamilies: ["aircraft"],
    mountsOn: ["wing"],
    maxCount: 1,
    symmetric: true,
    keywords: ["pod", "wing", "underwing", "payload", "sensor", "tank"],
    defaultReason: "Carries balanced sensor/battery pods cleanly beneath both wings.",
  },
  pitot_probe: {
    kind: "pitot_probe",
    label: "Pitot Airspeed Probe",
    allowedFamilies: ["aircraft"],
    mountsOn: ["fuselage", "wing"],
    maxCount: 1,
    keywords: ["pitot", "airspeed", "probe", "sensor", "nose"],
    defaultReason: "Adds a realistic forward airspeed probe on the nose/wing.",
  },

  // ---- Boat-specific extras ----
  deck_rails: {
    kind: "deck_rails",
    label: "Deck Safety Rails",
    allowedFamilies: ["boat"],
    mountsOn: ["hull", "cabin"],
    maxCount: 1,
    symmetric: true,
    keywords: ["rail", "rails", "deck", "safety", "bow", "handle"],
    defaultReason: "Frames both deck edges with low grab rails for marine realism.",
  },
  buoyancy_fenders: {
    kind: "buoyancy_fenders",
    label: "Side Hull Fenders",
    allowedFamilies: ["boat"],
    mountsOn: ["hull"],
    maxCount: 1,
    symmetric: true,
    keywords: ["fender", "buoyancy", "hull", "bumper", "dock"],
    defaultReason: "Adds twin side rubbing strakes/fenders along the waterline.",
  },

  // ---- Robotics / Arm / Hand / Hexapod extras ----
  cable_clips: {
    kind: "cable_clips",
    label: "Cable Routing Clips",
    allowedFamilies: ["robot_arm", "hand", "hexapod", "quadruped", "humanoid"],
    mountsOn: ["arm", "leg", "forearm", "palm", "body"],
    maxCount: 1,
    symmetric: true,
    keywords: ["cable", "wire", "clip", "routing", "harness", "tidy"],
    defaultReason: "Guides servo wires neatly along moving structural links.",
  },
  wrist_pad: {
    kind: "wrist_pad",
    label: "Ergonomic Wrist Pad",
    allowedFamilies: ["hand"],
    mountsOn: ["forearm", "wrist"],
    maxCount: 1,
    keywords: ["wrist", "pad", "cuff", "comfort", "ergonomic"],
    defaultReason: "Cushions the forearm cuff interface for prosthetic comfort.",
  },
  grip_pads: {
    kind: "grip_pads",
    label: "Rubberized Grip Pads",
    allowedFamilies: ["hand", "robot_arm"],
    mountsOn: ["palm", "arm"],
    maxCount: 1,
    symmetric: true,
    keywords: ["grip", "pad", "rubber", "friction", "palm", "gripper"],
    defaultReason: "Increases contact friction on payload-facing palm/jaw surfaces.",
  },
  sensor_mast: {
    kind: "sensor_mast",
    label: "Low Sensor Mast",
    allowedFamilies: ["hexapod", "quadruped", "tank_rover", "boat"],
    mountsOn: ["body", "hull", "chassis"],
    maxCount: 1,
    keywords: ["sensor", "mast", "lidar", "range", "beacon", "tower"],
    defaultReason: "Elevates range sensors cleanly above the body deck.",
  },

  // ---- Broadly shared functional extras (never car aero!) ----
  vent: {
    kind: "vent",
    label: "Cooling Vents",
    allowedFamilies: [
      "car",
      "drone",
      "aircraft",
      "boat",
      "tank_rover",
      "robot_arm",
      "hand",
      "hexapod",
      "quadruped",
      "humanoid",
    ],
    mountsOn: ["body", "hull", "fuselage", "frame", "forearm", "torso"],
    maxCount: 1,
    symmetric: true,
    keywords: ["vent", "cooling", "heat", "intake", "thermal", "airflow"],
    defaultReason: "Helps vent heat from internal motor drivers and batteries.",
  },
  canopy: {
    kind: "canopy",
    label: "Electronics Canopy",
    allowedFamilies: ["car", "drone", "aircraft", "boat"],
    mountsOn: ["body", "frame", "fuselage", "hull"],
    maxCount: 1,
    keywords: ["canopy", "cover", "cockpit", "shell", "dome"],
    defaultReason: "Encloses and protects onboard electronics from dust and debris.",
  },
  light_bar: {
    kind: "light_bar",
    label: "LED Light Strip",
    allowedFamilies: [
      "car",
      "tank",
      "drone",
      "aircraft",
      "boat",
      "tank_rover",
      "hexapod",
      "quadruped",
      "humanoid",
      "robot_arm",
    ],
    mountsOn: ["body", "hull", "frame", "fuselage", "head", "chassis"],
    maxCount: 1,
    symmetric: true,
    keywords: ["light", "lights", "led", "headlight", "beacon", "status"],
    defaultReason: "Adds front/status illumination for clear orientation in low light.",
  },
  antenna: {
    kind: "antenna",
    label: "Telemetry Antenna",
    allowedFamilies: [
      "tank",
      "tank_rover",
      "drone",
      "aircraft",
      "boat",
      "car",
      "hexapod",
      "quadruped",
      "humanoid",
      "robot_arm",
      "hand",
    ],
    mountsOn: ["turret", "hull", "body", "frame", "fuselage", "chassis", "forearm", "torso"],
    maxCount: 1,
    keywords: ["antenna", "radio", "telemetry", "signal", "range", "comms"],
    defaultReason: "Improves radio/telemetry range with a clear mounted whip mast.",
  },
  guard: {
    kind: "guard",
    label: "Protective Collar Ring",
    allowedFamilies: ["drone", "boat", "robot_arm", "hand", "hexapod", "quadruped"],
    mountsOn: ["frame", "hull", "wrist", "base", "drive"],
    maxCount: 1,
    keywords: ["guard", "collar", "ring", "safety", "shroud"],
    defaultReason: "Adds a structural guard collar around exposed rotating/moving parts.",
  },
  structural_brace: {
    kind: "structural_brace",
    label: "Structural Gusset Braces",
    allowedFamilies: "all",
    mountsOn: ["body", "hull", "chassis", "frame", "base", "arm", "fuselage", "palm"],
    maxCount: 1,
    symmetric: true,
    keywords: ["brace", "gusset", "stiff", "strong", "support", "structure"],
    defaultReason: "Reinforces the primary frame junction with neutral structural brackets.",
  },
};

export const CAR_ONLY_EXTRAS: ReadonlySet<ExtraKind> = new Set(["spoiler", "skirt", "scoop"]);

export function isExtraAllowedForFamily(
  kind: ExtraKind,
  family: string,
  variant?: string
): boolean {
  const desc = EXTRAS_CATALOG[kind];
  if (!desc) return false;
  if (desc.allowedFamilies !== "all") {
    const normalized = family.toLowerCase();
    if (!desc.allowedFamilies.some((f) => f === normalized)) return false;
  }
  if (desc.allowedVariants && variant && !desc.allowedVariants.includes(variant)) {
    return false;
  }
  return true;
}

export function getAllowedExtrasForFamily(
  family: string,
  variant?: string
): ExtraDescriptor[] {
  const fam = (family || "freeform").toLowerCase();
  // Unknown / freeform families receive ONLY neutral structural details — never car parts!
  if (fam === "freeform" || fam === "unknown" || fam === "generic") {
    return [EXTRAS_CATALOG.structural_brace];
  }
  return Object.values(EXTRAS_CATALOG).filter((d) =>
    isExtraAllowedForFamily(d.kind, fam, variant)
  );
}

export function getEnhanceSuggestionsForFamily(family: string): string[] {
  switch ((family || "").toLowerCase()) {
    case "tank":
      return ["More armour detail", "Better tracks", "Turret details", "Antenna and lights"];
    case "drone":
      return ["Prop guards & safety", "Landing skids", "Camera mount", "Telemetry & LEDs"];
    case "car":
      return ["Aero & cooling", "Rear spoiler", "Lights & bumper", "Side skirts"];
    case "aircraft":
      return ["Underwing pods", "Pitot & sensors", "Cockpit canopy", "Cooling & lights"];
    case "boat":
      return ["Deck rails", "Hull fenders", "Searchlight & lights", "Range antenna"];
    case "robot_arm":
      return ["Cable clips", "Gripper pads", "Cooling & collar", "Status LEDs"];
    case "hand":
      return ["Wrist cuff pad", "Cable routing clips", "Palm grip pads", "Status telemetry"];
    case "hexapod":
    case "quadruped":
      return ["Sensor mast", "Cable clips", "Actuator vents", "Status LEDs"];
    default:
      return ["Structural braces", "Clean mounting", "Reinforce base", "Keep simple"];
  }
}

export function isExtraShapeId(id: string): boolean {
  return /^(enh_|critic_|ai_ex_)/.test(id);
}

export function detectDisallowedCarExtrasInShapes(
  shapes: FreeformShape[],
  family: string
): string[] {
  if (family === "car") return [];
  const offenders: string[] = [];
  for (const s of shapes) {
    const text = `${s.id} ${s.label}`.toLowerCase();
    if (/\b(spoiler|rear wing blade|side aero skirt|aero skirt|roof air scoop)\b/.test(text)) {
      offenders.push(s.label);
    }
  }
  return offenders;
}

export interface ExtraAnchorMetrics {
  lengthMm: number;
  widthMm: number;
  hullTopY: number;
  turretTopY: number;
  turretX: number;
  turretRadius: number;
  bodyCenterY: number;
  baseY: number;
  colorToken: string;
}

/**
 * Builds deterministic geometry for a single family-approved extra anchored directly
 * to the primary structural hull/body/turret/frame — NEVER stacked onto previous extras.
 */
export function buildExtraShapes(
  kind: ExtraKind,
  opts: {
    idPrefix?: string;
    lengthMm?: number;
    widthMm?: number;
    topY?: number;
    colorToken?: string;
    anchor?: Partial<ExtraAnchorMetrics>;
  } = {}
): FreeformShape[] {
  const p = opts.idPrefix ?? `ex_${kind}`;
  const len = opts.anchor?.lengthMm ?? opts.lengthMm ?? 220;
  const wid = opts.anchor?.widthMm ?? opts.widthMm ?? 110;
  const hullTopY = opts.anchor?.hullTopY ?? opts.topY ?? 56;
  const turretTopY = opts.anchor?.turretTopY ?? hullTopY + 30;
  const turretX = opts.anchor?.turretX ?? -6;
  const turretR = opts.anchor?.turretRadius ?? 46;
  const bodyCenterY = opts.anchor?.bodyCenterY ?? Math.max(24, hullTopY * 0.58);
  const baseY = opts.anchor?.baseY ?? 18;
  const color = opts.anchor?.colorToken ?? opts.colorToken ?? "dark";

  switch (kind) {
    // ---- Car aero ----
    case "fin":
      return [
        {
          id: `${p}_fin`,
          kind: "extrude",
          label: "Vertical Tail Fin",
          group: "aero",
          materialRole: "body",
          colorToken: color,
          position: [-len * 0.42, hullTopY + 24, wid * 0.34],
          rotation: [0, 0, 0],
          size: [56, 44, 5],
          mirrorX: true,
          profile: [
            [-28, -22],
            [24, -22],
            [-6, 22],
            [-28, 12],
          ],
          depth: 5,
        },
      ];
    case "scoop":
      return [
        {
          id: `${p}_scoop`,
          kind: "wedge",
          label: "Roof Air Scoop",
          group: "aero",
          materialRole: "dark",
          colorToken: "dark",
          position: [len * 0.04, hullTopY + 8, 0],
          rotation: [0, 0, 0],
          size: [44, 13, 24],
        },
      ];
    case "vent":
      return [
        {
          id: `${p}_vent`,
          kind: "box",
          label: "Side Cooling Vent",
          group: "details",
          materialRole: "dark",
          colorToken: "dark",
          position: [-len * 0.06, Math.max(22, bodyCenterY), wid * 0.5 + 1],
          rotation: [0, 0, 0],
          size: [36, 10, 6],
          mirrorX: true,
        },
      ];
    case "spoiler":
      return [
        {
          id: `${p}_wing`,
          kind: "box",
          label: "Rear Spoiler Wing Blade",
          group: "aero",
          materialRole: "accent",
          colorToken: "dark",
          position: [-len * 0.45, hullTopY + 20, 0],
          rotation: [0, 0, -8],
          size: [26, 4, wid * 0.94],
        },
        {
          id: `${p}_pylon`,
          kind: "box",
          label: "Spoiler Pylon",
          group: "aero",
          materialRole: "dark",
          colorToken: "dark",
          position: [-len * 0.44, hullTopY + 9, wid * 0.24],
          rotation: [0, 0, 0],
          size: [14, 20, 5],
          mirrorX: true,
        },
      ];
    case "canopy":
      return [
        {
          id: `${p}_canopy`,
          kind: "capsule",
          label: "Electronics Canopy",
          group: "cabin",
          materialRole: "glass",
          colorToken: "glass",
          position: [len * 0.04, hullTopY + 11, 0],
          rotation: [0, 0, 90],
          size: [24, Math.min(92, len * 0.34), Math.min(64, wid * 0.52)],
        },
      ];
    case "skirt":
      return [
        {
          id: `${p}_skirt`,
          kind: "box",
          label: "Side Aero Skirt",
          group: "aero",
          materialRole: "dark",
          colorToken: "dark",
          position: [0, Math.max(12, baseY), wid * 0.5 + 4],
          rotation: [0, 0, 0],
          size: [len * 0.54, 7, 10],
          mirrorX: true,
        },
      ];
    case "light_bar":
      return [
        {
          id: `${p}_lbar`,
          kind: "box",
          label: "LED Light Strip",
          group: "lights",
          materialRole: "accent",
          colorToken: "accent",
          position: [len * 0.47, Math.max(20, bodyCenterY * 0.9), 0],
          rotation: [0, 0, 0],
          size: [5, 7, Math.min(96, wid * 0.65)],
        },
      ];
    case "antenna":
      return [
        {
          id: `${p}_ant`,
          kind: "cylinder",
          label: "Telemetry Antenna",
          group: "electronics",
          materialRole: "metal",
          colorToken: "metal",
          position: [turretX - turretR * 0.55, turretTopY + 24, wid * 0.22],
          rotation: [0, 0, 0],
          size: [2.8, 46, 2.8],
        },
      ];
    case "guard":
      return [
        {
          id: `${p}_guard`,
          kind: "torus",
          label: "Protective Collar Ring",
          group: "protection",
          materialRole: "dark",
          colorToken: "dark",
          position: [0, Math.max(24, hullTopY), 0],
          rotation: [0, 0, 0],
          size: [Math.min(260, wid * 0.98), 8, Math.min(260, wid * 0.98)],
        },
      ];
    case "bumper":
      return [
        {
          id: `${p}_bumper`,
          kind: "box",
          label: "Front Bumper Bar",
          group: "body",
          materialRole: "dark",
          colorToken: "dark",
          position: [len * 0.5, Math.max(20, baseY + 6), 0],
          rotation: [0, 0, 0],
          size: [12, 12, wid * 0.92],
        },
      ];

    // ---- Tank-specific armored details (anchored to real hull & turret!) ----
    case "reactive_armor":
      return [
        {
          id: `${p}_era_glacis`,
          kind: "box",
          label: "Glacis Reactive Armor Tiles",
          group: "armor",
          materialRole: "body",
          colorToken: color,
          position: [len * 0.36, bodyCenterY + 6, wid * 0.24],
          rotation: [0, 0, -28],
          size: [28, 7, 34],
          mirrorX: true,
        },
        {
          id: `${p}_era_cheek`,
          kind: "box",
          label: "Turret Cheek ERA Block",
          group: "armor",
          materialRole: "body",
          colorToken: color,
          position: [turretX + turretR * 0.62, hullTopY + 15, turretR * 0.72],
          rotation: [0, 26, 0],
          size: [24, 16, 8],
          mirrorX: true,
        },
      ];
    case "tank_side_skirts":
      return [
        {
          id: `${p}_skirt_panel`,
          kind: "box",
          label: "Armored Track Side Skirt",
          group: "armor",
          materialRole: "body",
          colorToken: color,
          position: [0, Math.max(26, hullTopY * 0.64), wid * 0.5 + 31],
          rotation: [0, 0, 0],
          size: [len * 0.84, 22, 5],
          mirrorX: true,
        },
      ];
    case "smoke_launchers":
      return [
        {
          id: `${p}_smoke`,
          kind: "cylinder",
          label: "Smoke Launcher Pod",
          group: "turret",
          materialRole: "metal",
          colorToken: "dark",
          position: [turretX + turretR * 0.38, hullTopY + 16, turretR * 0.88],
          rotation: [0, 0, 58],
          size: [8, 18, 8],
          mirrorX: true,
        },
      ];
    case "commander_cupola":
      return [
        {
          id: `${p}_cupola`,
          kind: "cylinder",
          label: "Commander Cupola Ring",
          group: "turret",
          materialRole: "dark",
          colorToken: "dark",
          position: [turretX - 8, turretTopY + 5, -14],
          rotation: [0, 0, 0],
          size: [28, 10, 28],
        },
        {
          id: `${p}_optics`,
          kind: "box",
          label: "Gunner Primary Sight",
          group: "turret",
          materialRole: "glass",
          colorToken: "glass",
          position: [turretX + 16, turretTopY + 6, 16],
          rotation: [0, 0, 0],
          size: [14, 10, 14],
        },
      ];
    case "spare_tracks":
      return [
        {
          id: `${p}_tracks`,
          kind: "box",
          label: "Spare Track Link Rack",
          group: "armor",
          materialRole: "rubber",
          colorToken: "rubber",
          position: [-len * 0.14, hullTopY + 4, wid * 0.42],
          rotation: [0, 0, 0],
          size: [36, 7, 16],
          mirrorX: true,
        },
      ];
    case "tow_hooks":
      return [
        {
          id: `${p}_tow`,
          kind: "torus",
          label: "Front Recovery Tow Hook",
          group: "hull",
          materialRole: "metal",
          colorToken: "metal",
          position: [len * 0.48, Math.max(22, baseY + 14), wid * 0.28],
          rotation: [0, 90, 0],
          size: [12, 4, 12],
          mirrorX: true,
        },
      ];
    case "searchlight":
      return [
        {
          id: `${p}_spot`,
          kind: "cylinder",
          label: "Armored Searchlight",
          group: "lights",
          materialRole: "accent",
          colorToken: "amber",
          position: [turretX + turretR * 0.56, hullTopY + 20, -turretR * 0.52],
          rotation: [0, 0, 90],
          size: [11, 12, 11],
        },
      ];

    // ---- Drone-specific details ----
    case "prop_guards":
      return [
        {
          id: `${p}_pguard_f`,
          kind: "torus",
          label: "Front Prop Guard Arc",
          group: "protection",
          materialRole: "dark",
          colorToken: "dark",
          position: [len * 0.3, hullTopY + 6, wid * 0.3],
          rotation: [0, 0, 0],
          size: [84, 5, 84],
          mirrorX: true,
        },
        {
          id: `${p}_pguard_r`,
          kind: "torus",
          label: "Rear Prop Guard Arc",
          group: "protection",
          materialRole: "dark",
          colorToken: "dark",
          position: [-len * 0.3, hullTopY + 6, wid * 0.3],
          rotation: [0, 0, 0],
          size: [84, 5, 84],
          mirrorX: true,
        },
      ];
    case "landing_skids":
      return [
        {
          id: `${p}_skid`,
          kind: "cylinder",
          label: "Carbon Landing Skid",
          group: "landing",
          materialRole: "dark",
          colorToken: "carbon",
          position: [0, 6, Math.max(38, wid * 0.24)],
          rotation: [0, 0, 90],
          size: [7, Math.max(110, len * 0.45), 7],
          mirrorX: true,
        },
      ];
    case "camera_mount":
      return [
        {
          id: `${p}_cam`,
          kind: "box",
          label: "Front Optical Camera Pod",
          group: "payload",
          materialRole: "dark",
          colorToken: "carbon",
          position: [len * 0.24, Math.max(20, bodyCenterY), 0],
          rotation: [0, 0, 0],
          size: [22, 18, 22],
        },
      ];

    // ---- Aircraft-specific details ----
    case "underwing_pods":
      return [
        {
          id: `${p}_pod`,
          kind: "capsule",
          label: "Underwing Sensor Pod",
          group: "payload",
          materialRole: "body",
          colorToken: "slate",
          position: [12, Math.max(44, hullTopY - 26), Math.max(72, wid * 0.24)],
          rotation: [0, 0, 90],
          size: [14, 54, 14],
          mirrorX: true,
        },
      ];
    case "pitot_probe":
      return [
        {
          id: `${p}_pitot`,
          kind: "cylinder",
          label: "Pitot Airspeed Probe",
          group: "sensor",
          materialRole: "metal",
          colorToken: "metal",
          position: [len * 0.52, Math.max(48, bodyCenterY), 0],
          rotation: [0, 0, 90],
          size: [3, 38, 3],
        },
      ];

    // ---- Boat-specific details ----
    case "deck_rails":
      return [
        {
          id: `${p}_rail`,
          kind: "box",
          label: "Deck Grab Rail",
          group: "details",
          materialRole: "metal",
          colorToken: "metal",
          position: [len * 0.14, hullTopY * 0.72, wid * 0.42],
          rotation: [0, 0, 0],
          size: [len * 0.36, 4, 4],
          mirrorX: true,
        },
      ];
    case "buoyancy_fenders":
      return [
        {
          id: `${p}_fender`,
          kind: "capsule",
          label: "Side Hull Fender",
          group: "hull",
          materialRole: "rubber",
          colorToken: "dark",
          position: [0, 18, wid * 0.52],
          rotation: [0, 0, 90],
          size: [14, len * 0.58, 14],
          mirrorX: true,
        },
      ];

    // ---- Robotics / Hand / Arm / Hexapod / Neutral ----
    case "cable_clips":
      return [
        {
          id: `${p}_clip`,
          kind: "torus",
          label: "Cable Routing Clip",
          group: "details",
          materialRole: "dark",
          colorToken: "dark",
          position: [0, Math.max(24, bodyCenterY), Math.max(12, wid * 0.16)],
          rotation: [0, 90, 0],
          size: [16, 4, 16],
          mirrorX: true,
        },
      ];
    case "wrist_pad":
      return [
        {
          id: `${p}_wpad`,
          kind: "box",
          label: "Ergonomic Wrist Pad",
          group: "forearm",
          materialRole: "rubber",
          colorToken: "dark",
          position: [-len * 0.32, Math.max(18, bodyCenterY - 8), 0],
          rotation: [0, 0, 0],
          size: [48, 8, 52],
        },
      ];
    case "grip_pads":
      return [
        {
          id: `${p}_gpad`,
          kind: "box",
          label: "Rubber Grip Pad",
          group: "details",
          materialRole: "rubber",
          colorToken: "rubber",
          position: [len * 0.12, Math.max(20, bodyCenterY), 0],
          rotation: [0, 0, 0],
          size: [28, 5, 36],
        },
      ];
    case "sensor_mast":
      return [
        {
          id: `${p}_mast`,
          kind: "cylinder",
          label: "Sensor Mast Tower",
          group: "sensor",
          materialRole: "metal",
          colorToken: "dark",
          position: [len * 0.08, hullTopY + 18, 0],
          rotation: [0, 0, 0],
          size: [10, 34, 10],
        },
      ];
    case "structural_brace":
      return [
        {
          id: `${p}_brace`,
          kind: "box",
          label: "Structural Gusset Brace",
          group: "structure",
          materialRole: "metal",
          colorToken: "metal",
          position: [0, Math.max(18, bodyCenterY), wid * 0.38],
          rotation: [0, 0, 0],
          size: [Math.min(48, len * 0.24), 10, 8],
          mirrorX: true,
        },
      ];
  }
}
