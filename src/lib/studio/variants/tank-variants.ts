import type { DesignBrief } from "../brief";
import type { DesignSpec, SpecAnimation, SpecConnection, SpecPart } from "../spec-schema";
import { validateAndFixShapes, type FreeformShape } from "../spec-v2";
import type { VariantDescriptor } from "./types";

interface TankVariantConfig {
  id: string;
  label: string;
  summary: string;
  hullLen: number;
  hullWid: number;
  hullH: number;
  trackY: number;
  roadWheelCount: number;
  roadWheelDia: number;
  hasTurret: boolean;
  turretDia: number;
  turretH: number;
  turretOffsetX: number;
  barrelLen: number;
  barrelDia: number;
  colorToken: string;
  turretRounded?: boolean;
}

function buildTankSpec(cfg: TankVariantConfig, brief: DesignBrief): DesignSpec {
  const halfLen = cfg.hullLen / 2;
  const trackZ = cfg.hullWid / 2 + 16;
  const trackLen = cfg.hullLen * 0.96;
  const trackSpan = trackLen * 0.84;
  const wheelY = cfg.roadWheelDia / 2 + 4;
  const hullBaseY = cfg.roadWheelDia + 2;
  const hullCenterY = hullBaseY + cfg.hullH / 2;
  const deckTopY = hullBaseY + cfg.hullH;
  const turretBaseY = deckTopY;
  const turretCenterY = turretBaseY + cfg.turretH / 2;

  // Strictly catalogue-based electronics: differential-drive geared motors, dual driver, battery, controller, turret servo
  const parts: SpecPart[] = [
    {
      id: "chassis",
      libraryKey: "chassis_plate",
      sku: null,
      label: "Inner Hull Floor Plate",
      role: "structure",
      generic: true,
      size: [Math.round(cfg.hullLen * 0.82), 5, Math.round(cfg.hullWid * 0.84)],
      position: [0, hullBaseY + 3, 0],
      rotation: [0, 0, 0],
      notes: "Base plate holding electronics inside armored hull.",
    },
    {
      id: "motor_l",
      libraryKey: "n20_motor",
      sku: null,
      label: "Left Track Geared Motor",
      role: "actuator",
      size: [34, 14, 14],
      position: [-halfLen * 0.56, hullBaseY + 12, -cfg.hullWid * 0.34],
      rotation: [0, 90, 0],
      notes: "Differential drive motor for left sprocket.",
    },
    {
      id: "motor_r",
      libraryKey: "n20_motor",
      sku: null,
      label: "Right Track Geared Motor",
      role: "actuator",
      size: [34, 14, 14],
      position: [-halfLen * 0.56, hullBaseY + 12, cfg.hullWid * 0.34],
      rotation: [0, 90, 0],
      notes: "Differential drive motor for right sprocket.",
    },
    {
      id: "driver",
      libraryKey: "l298n",
      sku: null,
      label: "Dual Track Motor Driver (L298N)",
      role: "driver",
      size: [43, 24, 43],
      position: [-halfLen * 0.25, hullBaseY + 18, 0],
      rotation: [0, 0, 0],
      notes: "Drives left and right track motors independently.",
    },
    {
      id: "mcu",
      libraryKey: "esp32_devkit",
      sku: null,
      label: "ESP32 Tank Controller",
      role: "controller",
      size: [52, 12, 28],
      position: [halfLen * 0.28, hullBaseY + 12, 0],
      rotation: [0, 0, 0],
      notes: "RC link and differential steering control.",
    },
    {
      id: "battery",
      libraryKey: "holder_18650",
      sku: null,
      label: "18650 Track Drive Battery",
      role: "power",
      size: [76, 21, 22],
      position: [0, hullBaseY + 16, 0],
      rotation: [0, 0, 0],
      notes: "Centered low inside hull for stability.",
    },
    {
      id: "power_switch",
      libraryKey: "toggle_switch",
      sku: null,
      label: "Power Switch",
      role: "power",
      generic: true,
      size: [14, 12, 10],
      position: [-halfLen * 0.62, hullBaseY + 14, cfg.hullWid * 0.22],
      rotation: [0, 0, 0],
      notes: "Inline battery cutoff switch.",
    },
  ];

  const connections: SpecConnection[] = [
    { from: "battery", to: "driver", type: "wire", note: "Main drive power" },
    { from: "mcu", to: "driver", type: "wire", note: "PWM steering signals" },
    { from: "driver", to: "motor_l", type: "wire", note: "Left track drive" },
    { from: "driver", to: "motor_r", type: "wire", note: "Right track drive" },
    { from: "mcu", to: "chassis", type: "screw", note: "Standoff mount" },
  ];

  const animations: SpecAnimation[] = [];

  if (cfg.hasTurret) {
    parts.push({
      id: "turret_servo",
      libraryKey: "sg90_servo",
      sku: null,
      label: "Turret Traverse Servo",
      role: "actuator",
      size: [24, 24, 12],
      position: [cfg.turretOffsetX, deckTopY - 8, 0],
      rotation: [0, 0, 0],
      notes: "Rotates the turret ring left and right.",
    });
    connections.push({ from: "turret_servo", to: "mcu", type: "wire", note: "Turret yaw PWM" });
    animations.push({
      id: "turret_traverse",
      label: "Traverse turret servo",
      targets: ["turret_servo"],
      kind: "oscillate",
      axis: "y",
      speed: 0.6,
    });
  }

  // Freeform tank armored body shapes (coherent named groups: hull, drive, turret, barrel, details)
  const shapes: FreeformShape[] = [
    // Main armored hull with sloped front glacis profile
    {
      id: "hull_main",
      kind: "extrude",
      label: "Sloped Armored Hull",
      group: "hull",
      materialRole: "body",
      colorToken: cfg.colorToken,
      position: [0, hullCenterY, 0],
      rotation: [0, 0, 0],
      size: [cfg.hullLen, cfg.hullH, cfg.hullWid],
      profile: [
        [-0.48, -0.5],
        [0.34, -0.5],
        [0.5, -0.14],
        [0.32, 0.5],
        [-0.48, 0.5],
        [-0.5, 0.1],
      ],
      depth: cfg.hullWid,
    },
    // Rear engine deck louvered grille plate
    {
      id: "engine_deck",
      kind: "box",
      label: "Rear Engine Deck Grille",
      group: "hull",
      materialRole: "dark",
      colorToken: "dark",
      position: [-halfLen * 0.6, deckTopY + 2, 0],
      rotation: [0, 0, 0],
      size: [cfg.hullLen * 0.28, 4, cfg.hullWid * 0.72],
    },
    // Front armored glacis trim plate
    {
      id: "glacis_plate",
      kind: "box",
      label: "Sloped Front Glacis Plate",
      group: "hull",
      materialRole: "body",
      colorToken: cfg.colorToken,
      position: [halfLen * 0.84, hullCenterY + 2, 0],
      rotation: [0, 0, -28],
      size: [cfg.hullLen * 0.26, 6, cfg.hullWid * 0.94],
    },
    // Left & right armored track fenders (mirrored cleanly)
    {
      id: "fender",
      kind: "box",
      label: "Armored Track Fender",
      group: "hull",
      materialRole: "body",
      colorToken: cfg.colorToken,
      position: [0, deckTopY - 2, trackZ],
      rotation: [0, 0, 0],
      size: [trackLen * 1.02, 5, 32],
      mirrorX: true,
    },
    // Driver hatch on forward deck
    {
      id: "driver_hatch",
      kind: "cylinder",
      label: "Driver Hatch",
      group: "hull",
      materialRole: "dark",
      colorToken: "dark",
      position: [halfLen * 0.56, deckTopY + 3, 0],
      rotation: [0, 0, 0],
      size: [26, 5, 26],
    },
  ];

  // Track units: outer rubber track loop (upper/lower/curved end caps), drive sprocket, idler wheel, road wheels
  shapes.push(
    {
      id: "track_top",
      kind: "box",
      label: "Track Loop Upper Run",
      group: "drive",
      materialRole: "rubber",
      colorToken: "rubber",
      position: [0, cfg.roadWheelDia + 5, trackZ],
      rotation: [0, 0, 0],
      size: [trackSpan, 5, 26],
      mirrorX: true,
    },
    {
      id: "track_bottom",
      kind: "box",
      label: "Track Loop Ground Run",
      group: "drive",
      materialRole: "rubber",
      colorToken: "rubber",
      position: [0, 2.5, trackZ],
      rotation: [0, 0, 0],
      size: [trackSpan, 5, 26],
      mirrorX: true,
    },
    {
      id: "track_front_slope",
      kind: "box",
      label: "Track Front Tension Run",
      group: "drive",
      materialRole: "rubber",
      colorToken: "rubber",
      position: [trackSpan / 2 + 12, wheelY + 6, trackZ],
      rotation: [0, 0, 56],
      size: [28, 5, 26],
      mirrorX: true,
    },
    {
      id: "track_rear_slope",
      kind: "box",
      label: "Track Rear Drive Run",
      group: "drive",
      materialRole: "rubber",
      colorToken: "rubber",
      position: [-trackSpan / 2 - 12, wheelY + 6, trackZ],
      rotation: [0, 0, -56],
      size: [28, 5, 26],
      mirrorX: true,
    },
    {
      id: "drive_sprocket",
      kind: "cylinder",
      label: "Rear Drive Sprocket",
      group: "drive",
      materialRole: "metal",
      colorToken: "dark",
      position: [-trackLen / 2 + 14, wheelY + 9, trackZ],
      rotation: [90, 0, 0],
      size: [cfg.roadWheelDia + 2, 22, cfg.roadWheelDia + 2],
      mirrorX: true,
    },
    {
      id: "idler_wheel",
      kind: "cylinder",
      label: "Front Idler Wheel",
      group: "drive",
      materialRole: "metal",
      colorToken: "dark",
      position: [trackLen / 2 - 14, wheelY + 9, trackZ],
      rotation: [90, 0, 0],
      size: [cfg.roadWheelDia, 22, cfg.roadWheelDia],
      mirrorX: true,
    }
  );

  for (let i = 0; i < cfg.roadWheelCount; i++) {
    const t = cfg.roadWheelCount === 1 ? 0 : i / (cfg.roadWheelCount - 1) - 0.5;
    const rx = t * (trackSpan - cfg.roadWheelDia * 1.15);
    shapes.push({
      id: `road_wheel_${i + 1}`,
      kind: "cylinder",
      label: `Road Wheel ${i + 1}`,
      group: "drive",
      materialRole: "metal",
      colorToken: cfg.colorToken,
      position: [rx, wheelY, trackZ],
      rotation: [90, 0, 0],
      size: [cfg.roadWheelDia, 20, cfg.roadWheelDia],
      mirrorX: true,
    });
  }

  // Turret + Ring + Barrel + Muzzle Brake + Hatch + Antenna (or Casemate for Tank Destroyer)
  if (cfg.hasTurret) {
    shapes.push(
      {
        id: "turret_ring",
        kind: "cylinder",
        label: "Turret Bearing Ring",
        group: "turret",
        materialRole: "metal",
        colorToken: "dark",
        position: [cfg.turretOffsetX, deckTopY + 3, 0],
        rotation: [0, 0, 0],
        size: [cfg.turretDia * 0.9, 6, cfg.turretDia * 0.9],
      },
      cfg.turretRounded
        ? {
            id: "turret_shell",
            kind: "cylinder",
            label: "Cast Armored Turret",
            group: "turret",
            materialRole: "body",
            colorToken: cfg.colorToken,
            position: [cfg.turretOffsetX, turretCenterY + 2, 0],
            rotation: [0, 0, 0],
            size: [cfg.turretDia, cfg.turretH, cfg.turretDia * 0.94],
          }
        : {
            id: "turret_shell",
            kind: "extrude",
            label: "Angular Composite Turret",
            group: "turret",
            materialRole: "body",
            colorToken: cfg.colorToken,
            position: [cfg.turretOffsetX, turretCenterY + 2, 0],
            rotation: [0, 0, 0],
            size: [cfg.turretDia * 1.16, cfg.turretH, cfg.turretDia * 0.92],
            profile: [
              [-0.5, -0.5],
              [0.36, -0.5],
              [0.5, 0],
              [0.3, 0.5],
              [-0.48, 0.5],
            ],
            depth: cfg.turretDia * 0.92,
          },
      {
        id: "gun_mantlet",
        kind: "box",
        label: "Gun Mantlet",
        group: "turret",
        materialRole: "dark",
        colorToken: "dark",
        position: [cfg.turretOffsetX + cfg.turretDia * 0.52, turretCenterY + 2, 0],
        rotation: [0, 0, 0],
        size: [20, cfg.turretH * 0.58, cfg.turretDia * 0.44],
      },
      {
        id: "turret_hatch",
        kind: "cylinder",
        label: "Commander Hatch",
        group: "turret",
        materialRole: "dark",
        colorToken: "dark",
        position: [cfg.turretOffsetX - 10, turretBaseY + cfg.turretH + 5, -14],
        rotation: [0, 0, 0],
        size: [24, 6, 24],
      },
      {
        id: "loader_hatch",
        kind: "cylinder",
        label: "Loader Hatch",
        group: "turret",
        materialRole: "dark",
        colorToken: "dark",
        position: [cfg.turretOffsetX - 8, turretBaseY + cfg.turretH + 4, 16],
        rotation: [0, 0, 0],
        size: [18, 4, 18],
      },
      {
        id: "turret_antenna",
        kind: "cylinder",
        label: "Whip Radio Antenna",
        group: "turret",
        materialRole: "metal",
        colorToken: "metal",
        position: [cfg.turretOffsetX - cfg.turretDia * 0.4, turretBaseY + cfg.turretH + 34, -cfg.turretDia * 0.28],
        rotation: [0, 0, 0],
        size: [2.5, 66, 2.5],
      }
    );
  } else {
    // Low sloped casemate superstructure for Tank Destroyer
    shapes.push(
      {
        id: "casemate_shell",
        kind: "extrude",
        label: "Armored Casemate Superstructure",
        group: "turret",
        materialRole: "body",
        colorToken: cfg.colorToken,
        position: [cfg.turretOffsetX, turretCenterY + 1, 0],
        rotation: [0, 0, 0],
        size: [cfg.hullLen * 0.56, cfg.turretH, cfg.hullWid * 0.88],
        profile: [
          [-0.48, -0.5],
          [0.5, -0.5],
          [0.24, 0.5],
          [-0.44, 0.5],
        ],
        depth: cfg.hullWid * 0.88,
      },
      {
        id: "turret_hatch",
        kind: "cylinder",
        label: "Commander Roof Hatch",
        group: "turret",
        materialRole: "dark",
        colorToken: "dark",
        position: [cfg.turretOffsetX - 18, turretBaseY + cfg.turretH + 3, -14],
        rotation: [0, 0, 0],
        size: [24, 5, 24],
      },
      {
        id: "turret_antenna",
        kind: "cylinder",
        label: "Casemate Radio Antenna",
        group: "turret",
        materialRole: "metal",
        colorToken: "metal",
        position: [cfg.turretOffsetX - 38, turretBaseY + cfg.turretH + 34, 24],
        rotation: [0, 0, 0],
        size: [2.5, 66, 2.5],
      }
    );
  }

  // Main gun barrel + fume extractor + muzzle brake (clear `barrel` group for forward explode!)
  const barrelStartX = cfg.hasTurret
    ? cfg.turretOffsetX + cfg.turretDia * 0.58
    : cfg.turretOffsetX + cfg.hullLen * 0.24;
  const barrelCenterX = barrelStartX + cfg.barrelLen / 2;
  const barrelY = turretCenterY + 2;
  shapes.push(
    {
      id: "gun_barrel",
      kind: "cylinder",
      label: "Main Gun Barrel",
      group: "barrel",
      materialRole: "metal",
      colorToken: "dark",
      position: [barrelCenterX, barrelY, 0],
      rotation: [0, 0, 90],
      size: [cfg.barrelDia, cfg.barrelLen, cfg.barrelDia],
    },
    {
      id: "bore_evacuator",
      kind: "cylinder",
      label: "Fume Extractor Sleeve",
      group: "barrel",
      materialRole: "body",
      colorToken: cfg.colorToken,
      position: [barrelStartX + cfg.barrelLen * 0.42, barrelY, 0],
      rotation: [0, 0, 90],
      size: [cfg.barrelDia * 1.65, 24, cfg.barrelDia * 1.65],
    },
    {
      id: "muzzle_brake",
      kind: "box",
      label: "Muzzle Brake",
      group: "barrel",
      materialRole: "dark",
      colorToken: "dark",
      position: [barrelStartX + cfg.barrelLen + 6, barrelY, 0],
      rotation: [0, 0, 0],
      size: [14, cfg.barrelDia * 1.55, cfg.barrelDia * 1.8],
    }
  );

  const fixed = validateAndFixShapes(shapes, { family: "tank" });
  return {
    specVersion: 1,
    title: brief.object_name.slice(0, 64),
    summary: `${brief.object_name} — ${cfg.summary}`,
    units: "mm",
    family: "tank",
    variant: cfg.id,
    styleKeywords: brief.style_keywords,
    assumptions: [
      "Tracked armored tank layout with differential drive, turret ring, and road wheels.",
      "Concept model. Sizes are approximate — check track tension and motor torque before building.",
    ],
    openQuestions: [
      "Add reactive armor tiles or smoke launchers via Enhance?",
      "Upgrade motors to higher-torque gearmotors for heavier armor?",
    ],
    parts,
    connections,
    animations,
    shapes: fixed.shapes,
  };
}

export const TANK_VARIANTS: VariantDescriptor[] = [
  {
    id: "tank_ww2",
    family: "tank",
    label: "WWII-Style Tank",
    description: "Rounded cast turret, stepped armored hull, muzzle brake, 5 road wheels per side.",
    match: (b) => /\b(ww2|wwii|world\s*war|panzer|sherman|tiger|vintage|classic)\b/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    build: (b) => ({
      spec: buildTankSpec(
        {
          id: "tank_ww2",
          label: "WWII-Style Tank",
          summary: "Classic tracked tank with stepped glacis hull, rounded cast turret, muzzle brake, sprockets, idlers, and 10 road wheels.",
          hullLen: 236,
          hullWid: 128,
          hullH: 38,
          trackY: 20,
          roadWheelCount: 5,
          roadWheelDia: 30,
          hasTurret: true,
          turretDia: 88,
          turretH: 34,
          turretOffsetX: -4,
          barrelLen: 126,
          barrelDia: 10,
          colorToken: "slate",
          turretRounded: true,
        },
        b
      ),
      extrasApplied: [],
    }),
  },
  {
    id: "tank_light_recon",
    family: "tank",
    label: "Light Recon Tank",
    description: "Compact fast tracked hull, low profile turret, shorter barrel, 4 road wheels per side.",
    match: (b) => /\b(light|recon|scout|compact|mini|small|fast)\b/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    build: (b) => ({
      spec: buildTankSpec(
        {
          id: "tank_light_recon",
          label: "Light Recon Tank",
          summary: "Compact tracked recon tank with sloped hull, agile low turret, autocannon barrel, and 8 road wheels.",
          hullLen: 200,
          hullWid: 116,
          hullH: 32,
          trackY: 18,
          roadWheelCount: 4,
          roadWheelDia: 28,
          hasTurret: true,
          turretDia: 74,
          turretH: 26,
          turretOffsetX: 4,
          barrelLen: 96,
          barrelDia: 8.5,
          colorToken: "olive",
        },
        b
      ),
      extrasApplied: [],
    }),
  },
  {
    id: "tank_destroyer",
    family: "tank",
    label: "Turretless Tank Destroyer",
    description: "Low-slung sloped casemate superstructure with long fixed gun barrel and heavy tracks.",
    match: (b) => /\b(destroyer|casemate|turretless|stug|assault\s*gun)\b/i.test(`${b.object_name} ${b.style_keywords.join(" ")}`),
    build: (b) => ({
      spec: buildTankSpec(
        {
          id: "tank_destroyer",
          label: "Turretless Tank Destroyer",
          summary: "Low-profile turretless casemate tank destroyer with long fixed barrel, muzzle brake, sprockets, idlers, and 10 road wheels.",
          hullLen: 244,
          hullWid: 130,
          hullH: 34,
          trackY: 19,
          roadWheelCount: 5,
          roadWheelDia: 30,
          hasTurret: false,
          turretDia: 92,
          turretH: 32,
          turretOffsetX: 8,
          barrelLen: 152,
          barrelDia: 11,
          colorToken: "olive",
        },
        b
      ),
      extrasApplied: [],
    }),
  },
  {
    id: "tank_mbt",
    family: "tank",
    label: "Modern Battle Tank",
    description: "Composite sloped glacis hull, angular turret, long smoothbore barrel, fume extractor, muzzle brake, full road-wheel track units.",
    match: () => true,
    build: (b) => ({
      spec: buildTankSpec(
        {
          id: "tank_mbt",
          label: "Modern Battle Tank",
          summary: "Modern armored battle tank with sloped hull, angular turret on bearing ring, barrel with fume extractor & muzzle brake, left/right track units (sprockets, idlers, 10 road wheels), hatches, antenna, and fenders.",
          hullLen: 260,
          hullWid: 134,
          hullH: 34,
          trackY: 19,
          roadWheelCount: 5,
          roadWheelDia: 30,
          hasTurret: true,
          turretDia: 96,
          turretH: 30,
          turretOffsetX: -6,
          barrelLen: 146,
          barrelDia: 10.5,
          colorToken: "olive",
        },
        b
      ),
      extrasApplied: [],
    }),
  },
];
