import type { DesignSpec, PartRole, SpecAnimation, SpecConnection, SpecPart } from "./spec-schema";
import { getEstimatedMassG } from "./parts/drone-and-robot-pack";

export type ArchetypeId =
  | "quadcopter"
  | "rc_car"
  | "rover_4wd"
  | "line_follower"
  | "robot_arm_2dof_3dof"
  | "pan_tilt_camera"
  | "hexapod_basic"
  | "generic";

export interface ArchetypeParamDef {
  key: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
}

export interface AssemblyMate {
  id: string;
  type: "attach" | "offset" | "concentric" | "align-face";
  partId: string;
  targetId: string;
  note: string;
}

export interface DesignCheckItem {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  detail: string;
  affectedPartIds?: string[];
}

export interface ArchetypeDefinition {
  id: ArchetypeId;
  name: string;
  description: string;
  requiredRoles: PartRole[];
  params: ArchetypeParamDef[];
  disallowedLibraryKeys: Record<string, { replaceWith: string; reason: string }>;
}

export const ARCHETYPES: Record<ArchetypeId, ArchetypeDefinition> = {
  quadcopter: {
    id: "quadcopter",
    name: "X-Quadcopter Drone",
    description: "4-motor X-frame multirotor with alternating CW/CCW props, 4-in-1 ESC, FC stack, LiPo battery, and radio receiver.",
    requiredRoles: ["structure", "actuator", "driver", "controller", "power"],
    params: [
      { key: "wheelbaseMm", label: "Wheelbase", unit: "mm", min: 120, max: 450, step: 5, defaultValue: 220 },
      { key: "armWidthMm", label: "Arm width", unit: "mm", min: 10, max: 30, step: 1, defaultValue: 16 },
      { key: "propDiameterMm", label: "Prop diameter", unit: "mm", min: 60, max: 260, step: 2, defaultValue: 127 },
      { key: "motorDiaMm", label: "Motor diameter", unit: "mm", min: 12, max: 36, step: 1, defaultValue: 28 },
      { key: "batteryCells", label: "Battery cells (S)", unit: "S", min: 2, max: 6, step: 1, defaultValue: 4 },
      { key: "stackSizeMm", label: "Stack size", unit: "mm", min: 20, max: 36, step: 1, defaultValue: 36 },
    ],
    disallowedLibraryKeys: {
      n20_motor: {
        replaceWith: "motor_brushless",
        reason: "N20 geared motors are too heavy/slow for multirotor lift; swapped to brushless outrunner motor.",
      },
      wheel: {
        replaceWith: "propeller",
        reason: "Wheels are unsuitable for a quadcopter; swapped to propeller.",
      },
    },
  },
  rc_car: {
    id: "rc_car",
    name: "RC Car",
    description: "Rear-drive or 4-wheel styled RC car with narrow chassis, body shell, wheels, motor, battery, and receiver.",
    requiredRoles: ["structure", "actuator", "power", "controller"],
    params: [
      { key: "lengthMm", label: "Chassis length", unit: "mm", min: 140, max: 360, step: 5, defaultValue: 220 },
      { key: "widthMm", label: "Chassis width", unit: "mm", min: 60, max: 180, step: 5, defaultValue: 92 },
      { key: "wheelDiaMm", label: "Wheel diameter", unit: "mm", min: 32, max: 90, step: 2, defaultValue: 54 },
      { key: "clearanceMm", label: "Ground clearance", unit: "mm", min: 6, max: 35, step: 1, defaultValue: 16 },
    ],
    disallowedLibraryKeys: {
      propeller: { replaceWith: "wheel", reason: "Propellers are unsuitable for a ground RC car; swapped to wheel." },
    },
  },
  rover_4wd: {
    id: "rover_4wd",
    name: "4WD Rover",
    description: "Four-wheel differential-drive robot rover with controller, L298N driver, ultrasonic sensor, and battery.",
    requiredRoles: ["structure", "actuator", "driver", "controller", "power", "sensor"],
    params: [
      { key: "lengthMm", label: "Deck length", unit: "mm", min: 140, max: 320, step: 5, defaultValue: 200 },
      { key: "widthMm", label: "Deck width", unit: "mm", min: 90, max: 200, step: 5, defaultValue: 120 },
      { key: "wheelDiaMm", label: "Wheel diameter", unit: "mm", min: 40, max: 100, step: 2, defaultValue: 64 },
    ],
    disallowedLibraryKeys: {},
  },
  line_follower: {
    id: "line_follower",
    name: "Line Follower Bot",
    description: "Compact 2-wheel robot with front IR sensors, caster ball, microcontroller, and motor driver.",
    requiredRoles: ["structure", "actuator", "driver", "controller", "sensor", "power"],
    params: [
      { key: "lengthMm", label: "Base length", unit: "mm", min: 100, max: 220, step: 5, defaultValue: 140 },
      { key: "widthMm", label: "Base width", unit: "mm", min: 70, max: 160, step: 5, defaultValue: 100 },
      { key: "wheelDiaMm", label: "Wheel diameter", unit: "mm", min: 32, max: 72, step: 2, defaultValue: 48 },
    ],
    disallowedLibraryKeys: {},
  },
  robot_arm_2dof_3dof: {
    id: "robot_arm_2dof_3dof",
    name: "Robot Arm (2–3 DOF)",
    description: "Articulated desktop arm with base, servo joints, arm links, and parallel jaw gripper.",
    requiredRoles: ["structure", "actuator", "controller"],
    params: [
      { key: "baseDiaMm", label: "Base size", unit: "mm", min: 60, max: 150, step: 5, defaultValue: 96 },
      { key: "link1LenMm", label: "Lower link", unit: "mm", min: 50, max: 160, step: 5, defaultValue: 95 },
      { key: "link2LenMm", label: "Upper link", unit: "mm", min: 45, max: 140, step: 5, defaultValue: 80 },
    ],
    disallowedLibraryKeys: {},
  },
  pan_tilt_camera: {
    id: "pan_tilt_camera",
    name: "Pan-Tilt Camera Rig",
    description: "2-axis SG90 servo camera mount with L-bracket and compact camera module.",
    requiredRoles: ["structure", "actuator", "sensor", "controller"],
    params: [
      { key: "baseSizeMm", label: "Base size", unit: "mm", min: 50, max: 140, step: 5, defaultValue: 80 },
      { key: "mastHeightMm", label: "Mast height", unit: "mm", min: 30, max: 120, step: 5, defaultValue: 55 },
    ],
    disallowedLibraryKeys: {},
  },
  hexapod_basic: {
    id: "hexapod_basic",
    name: "Basic Hexapod",
    description: "6-legged walking robot platform with central chassis, 6 servo legs, controller, and battery.",
    requiredRoles: ["structure", "actuator", "controller", "power"],
    params: [
      { key: "bodyLengthMm", label: "Body length", unit: "mm", min: 100, max: 240, step: 5, defaultValue: 150 },
      { key: "bodyWidthMm", label: "Body width", unit: "mm", min: 65, max: 140, step: 5, defaultValue: 90 },
      { key: "legLenMm", label: "Leg reach", unit: "mm", min: 40, max: 100, step: 5, defaultValue: 62 },
    ],
    disallowedLibraryKeys: {},
  },
  generic: {
    id: "generic",
    name: "Generic Hardware Concept",
    description: "Flexible custom hardware layout built from library parts and generic primitives.",
    requiredRoles: ["structure"],
    params: [
      { key: "baseWidthMm", label: "Base width", unit: "mm", min: 60, max: 320, step: 5, defaultValue: 160 },
      { key: "baseDepthMm", label: "Base depth", unit: "mm", min: 60, max: 260, step: 5, defaultValue: 110 },
    ],
    disallowedLibraryKeys: {},
  },
};

export function listArchetypes(): ArchetypeDefinition[] {
  return Object.values(ARCHETYPES);
}

export function getDefaultParams(id: ArchetypeId): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of ARCHETYPES[id].params) out[p.key] = p.defaultValue;
  return out;
}

export function detectArchetypeFromIdea(idea: string): ArchetypeId {
  const lower = idea.toLowerCase();
  if (/\b(quad|quadcopter|drone|multirotor|fpv|uav|hexacopter)\b/.test(lower)) return "quadcopter";
  if (/\b(f1|formula|rc\s*car|race\s*car|racing|batmobile|audi|lamborghini|bugatti|car)\b/.test(lower)) return "rc_car";
  if (/\b(line\s*follow|line-follow|linebot)\b/.test(lower)) return "line_follower";
  if (/\b(rover|4wd|obstacle|tank|ugv)\b/.test(lower)) return "rover_4wd";
  if (/\b(arm|gripper|manipulator|dof|pick\s*and\s*place)\b/.test(lower)) return "robot_arm_2dof_3dof";
  if (/\b(pan[\s-]*tilt|gimbal|turret|camera\s*mount)\b/.test(lower)) return "pan_tilt_camera";
  if (/\b(hexapod|spider|6[\s-]*leg|walker)\b/.test(lower)) return "hexapod_basic";
  return "generic";
}

export interface GeneratedArchetypeOutput {
  spec: DesignSpec;
  archetypeId: ArchetypeId;
  params: Record<string, number>;
  mates: AssemblyMate[];
  suggestionsAdded: string[];
}

export function generateArchetypeSpec(
  archetypeId: ArchetypeId,
  rawParams: Record<string, number> = {},
  opts: { title?: string; subtitle?: string } = {}
): GeneratedArchetypeOutput {
  const def = ARCHETYPES[archetypeId];
  const params = { ...getDefaultParams(archetypeId) };
  for (const pd of def.params) {
    const val = rawParams[pd.key];
    if (typeof val === "number" && Number.isFinite(val)) {
      params[pd.key] = Math.min(pd.max, Math.max(pd.min, val));
    }
  }

  const parts: SpecPart[] = [];
  const connections: SpecConnection[] = [];
  const animations: SpecAnimation[] = [];
  const mates: AssemblyMate[] = [];
  const suggestionsAdded: string[] = [];

  if (archetypeId === "quadcopter") {
    const wb = params.wheelbaseMm!;
    const armW = params.armWidthMm!;
    const propDia = params.propDiameterMm!;
    const motorDia = params.motorDiaMm!;
    const cells = Math.round(params.batteryCells!);
    const stackSize = params.stackSizeMm!;
    const motorR = wb / 2;
    const frameH = 32;
    const motorH = 26;
    const baseY = 16;

    parts.push({
      id: "frame",
      libraryKey: "frame_x_quad",
      sku: null,
      label: "X-Quad Carbon Frame",
      role: "structure",
      size: [wb, frameH, wb],
      position: [0, baseY + frameH / 2, 0],
      rotation: [0, 0, 0],
      notes: `Wheelbase ${wb} mm, arm width ${armW} mm (approximate)`,
    });

    const corners: Array<{ id: string; label: string; deg: number; dir: "CW" | "CCW" }> = [
      { id: "fl", label: "Front-Left", deg: 135, dir: "CW" },
      { id: "fr", label: "Front-Right", deg: 45, dir: "CCW" },
      { id: "rl", label: "Rear-Left", deg: 225, dir: "CCW" },
      { id: "rr", label: "Rear-Right", deg: 315, dir: "CW" },
    ];

    for (const c of corners) {
      const rad = (c.deg * Math.PI) / 180;
      const mx = Math.round(Math.cos(rad) * motorR * 0.94);
      const mz = Math.round(Math.sin(rad) * motorR * 0.94);
      const motorY = baseY + 10 + motorH / 2;
      const propY = baseY + 10 + motorH + 4;

      parts.push({
        id: `motor_${c.id}`,
        libraryKey: "motor_brushless",
        sku: null,
        label: `${c.label} Brushless Motor`,
        role: "actuator",
        size: [motorDia, motorH, motorDia],
        position: [mx, motorY, mz],
        rotation: [0, 0, 0],
        notes: `Typical ${motorDia} mm class brushless outrunner (${c.dir})`,
      });
      parts.push({
        id: `prop_${c.id}`,
        libraryKey: "propeller",
        sku: null,
        label: `${c.label} Prop (${c.dir})`,
        role: "actuator",
        size: [propDia, 10, propDia],
        position: [mx, propY, mz],
        rotation: [0, 0, 0],
        notes: `${Math.round(propDia / 25.4 * 10) / 10}" ${c.dir} propeller`,
      });
      parts.push({
        id: `foot_${c.id}`,
        libraryKey: "landing_gear",
        sku: null,
        label: `${c.label} Landing Foot`,
        role: "structure",
        generic: true,
        size: [14, 16, 14],
        position: [mx, 8, mz],
        rotation: [0, 0, 0],
        notes: "Motor arm skid pad",
      });

      connections.push({ from: `motor_${c.id}`, to: "frame", type: "bolt", note: "4× M3 motor mount bolts" });
      connections.push({ from: `prop_${c.id}`, to: `motor_${c.id}`, type: "bolt", note: `${c.dir} prop nut` });
      connections.push({ from: `motor_${c.id}`, to: "esc", type: "solder", note: "3-phase motor wires" });
      connections.push({ from: `foot_${c.id}`, to: "frame", type: "clip", note: "Under-arm skid" });

      mates.push({ id: `m_motor_${c.id}`, type: "attach", partId: `motor_${c.id}`, targetId: "frame", note: `Arm tip (${c.deg}°)` });
      mates.push({ id: `m_prop_${c.id}`, type: "concentric", partId: `prop_${c.id}`, targetId: `motor_${c.id}`, note: `${c.dir} shaft` });

      animations.push({
        id: `spin_${c.id}`,
        label: `Spin ${c.label} (${c.dir})`,
        targets: [`prop_${c.id}`],
        kind: "rotate",
        axis: "y",
        speed: c.dir === "CW" ? 6.0 : -6.0,
      });
    }

    parts.push({
      id: "esc",
      libraryKey: "esc_4in1",
      sku: null,
      label: "4-in-1 ESC",
      role: "driver",
      size: [stackSize, 7, stackSize],
      position: [0, baseY + 11, 0],
      rotation: [0, 0, 0],
      notes: "Typical 30.5×30.5 mm stack mount",
    });
    parts.push({
      id: "fc",
      libraryKey: "flight_controller_board",
      sku: null,
      label: "Flight Controller",
      role: "controller",
      size: [stackSize, 8, stackSize],
      position: [0, baseY + 23, 0],
      rotation: [0, 0, 0],
      notes: "F4/F7 stack flight controller (check datasheet)",
    });
    parts.push({
      id: "battery",
      libraryKey: "battery_lipo",
      sku: null,
      label: `${cells}S LiPo Battery`,
      role: "power",
      size: [75, 22 + cells * 2.5, 36],
      position: [0, baseY + frameH + (22 + cells * 2.5) / 2 + 2, 0],
      rotation: [0, 0, 0],
      notes: `Typical ${cells}S LiPo pack (estimate)`,
    });
    parts.push({
      id: "strap",
      libraryKey: "battery_strap",
      sku: null,
      label: "Battery Strap",
      role: "fastener",
      generic: true,
      size: [42, 26 + cells * 2.5, 18],
      position: [0, baseY + frameH + (22 + cells * 2.5) / 2 + 2, 0],
      rotation: [0, 0, 0],
      notes: "Hook-and-loop top plate strap",
    });
    parts.push({
      id: "rx",
      libraryKey: "receiver",
      sku: null,
      label: "Radio Receiver (ELRS)",
      role: "controller",
      size: [18, 4, 12],
      position: [0, baseY + 22, -stackSize * 0.72],
      rotation: [0, 0, 0],
      notes: "2.4 GHz radio link receiver",
    });
    parts.push({
      id: "cam",
      libraryKey: "fpv_camera",
      sku: null,
      label: "FPV Camera",
      role: "sensor",
      size: [19, 19, 21],
      position: [stackSize * 0.65, baseY + 24, 0],
      rotation: [0, 90, 0],
      notes: "Optional nose-mounted FPV camera",
    });
    parts.push({
      id: "vtx",
      libraryKey: "vtx",
      sku: null,
      label: "Video Transmitter (VTX)",
      role: "wiring",
      size: [28, 6, 20],
      position: [-stackSize * 0.85, baseY + 20, 0],
      rotation: [0, 0, 0],
      notes: "Optional 5.8 GHz VTX",
    });
    parts.push({
      id: "antenna",
      libraryKey: "antenna",
      sku: null,
      label: "VTX Antenna",
      role: "wiring",
      size: [12, 46, 12],
      position: [-stackSize * 1.15, baseY + 42, 0],
      rotation: [0, 0, 0],
      notes: "Rear dipole/RHCP antenna",
    });

    connections.push(
      { from: "esc", to: "frame", type: "screw", note: "M3 nylon stack standoffs" },
      { from: "fc", to: "esc", type: "wire", note: "8-pin FC-to-ESC harness" },
      { from: "battery", to: "esc", type: "wire", note: "XT60 main power lead" },
      { from: "strap", to: "battery", type: "clip", note: "Holds LiPo on top plate" },
      { from: "rx", to: "fc", type: "solder", note: "UART CRSF/SBUS" },
      { from: "cam", to: "fc", type: "wire", note: "Video in + 5V + GND" },
      { from: "vtx", to: "fc", type: "solder", note: "Video out + SmartAudio" },
      { from: "antenna", to: "vtx", type: "press-fit", note: "U.FL / SMA connector" }
    );
    mates.push(
      { id: "m_esc", type: "align-face", partId: "esc", targetId: "frame", note: "Bottom stack" },
      { id: "m_fc", type: "offset", partId: "fc", targetId: "esc", note: "+12 mm above ESC" },
      { id: "m_bat", type: "attach", partId: "battery", targetId: "frame", note: "Top plate" }
    );
    suggestionsAdded.push(
      "Added: 4 brushless motors (alternating CW/CCW), 4 propellers, 1 4-in-1 ESC, 1 flight controller, 1 LiPo battery, 1 radio receiver, 1 FPV camera, 1 VTX"
    );

    return {
      archetypeId,
      params,
      mates,
      suggestionsAdded,
      spec: {
        specVersion: 1,
        title: opts.title ?? "X-Quadcopter Drone",
        summary:
          opts.subtitle ??
          `Parametric ${wb} mm X-quadcopter concept with alternating CW/CCW ${Math.round(propDia)} mm propellers, 4-in-1 ESC, flight controller, ${cells}S LiPo battery, and radio receiver.`,
        units: "mm",
        assumptions: [
          "Concept model. Sizes and masses are approximate — verify part datasheets before fabrication.",
          `Motor layout placed symmetrically on a ${wb} mm wheelbase circle.`,
          "Alternating CW/CCW spin order cancels yaw torque (FL: CW, FR: CCW, RL: CCW, RR: CW).",
        ],
        openQuestions: [
          "Do you want to add a GPS module for return-to-home?",
          "Enter motor thrust (g) to estimate thrust-to-weight ratio.",
        ],
        parts,
        connections,
        animations,
      },
    };
  }

  if (archetypeId === "rc_car") {
    const len = params.lengthMm!;
    const wid = params.widthMm!;
    const wDia = params.wheelDiaMm!;
    const clr = params.clearanceMm!;
    const wheelY = wDia / 2;
    const deckY = Math.max(clr, wDia * 0.36);

    parts.push(
      { id: "chassis", libraryKey: "chassis_plate", sku: null, label: "Chassis Plate", role: "structure", generic: true, size: [len, 5, wid], position: [0, deckY, 0], rotation: [0, 0, 0], notes: "" },
      { id: "front_wing", libraryKey: "wing_plate", sku: null, label: "Front Wing", role: "structure", generic: true, size: [wid * 1.45, 4, 30], position: [len * 0.54, clr * 0.85, 0], rotation: [0, 90, 0], notes: "Aero front splitter" },
      { id: "rear_wing", libraryKey: "wing_plate", sku: null, label: "Rear Wing", role: "structure", generic: true, size: [wid * 1.25, 4, 26], position: [-len * 0.52, deckY + 38, 0], rotation: [0, 90, 0], notes: "Elevated rear spoiler" },
      { id: "shell", libraryKey: "shell_body", sku: null, label: opts.subtitle ? `${opts.subtitle} Shell` : "Body Shell", role: "structure", generic: true, size: [len * 0.92, 34, wid * 0.85], position: [0, deckY + 19, 0], rotation: [0, 0, 0], notes: "Generic extruded body profile" },
      { id: "axle_f", libraryKey: "axle", sku: null, label: "Front Axle", role: "structure", generic: true, size: [6, 6, wid + 36], position: [len * 0.32, wheelY, 0], rotation: [0, 0, 0], notes: "" },
      { id: "axle_r", libraryKey: "axle", sku: null, label: "Rear Axle", role: "structure", generic: true, size: [6, 6, wid + 36], position: [-len * 0.32, wheelY, 0], rotation: [0, 0, 0], notes: "" },
      { id: "wheel_fl", libraryKey: "wheel", sku: null, label: "Front-Left Wheel", role: "actuator", size: [22, wDia, wDia], position: [len * 0.32, wheelY, -(wid / 2 + 16)], rotation: [0, 90, 0], notes: "" },
      { id: "wheel_fr", libraryKey: "wheel", sku: null, label: "Front-Right Wheel", role: "actuator", size: [22, wDia, wDia], position: [len * 0.32, wheelY, wid / 2 + 16], rotation: [0, 90, 0], notes: "" },
      { id: "wheel_rl", libraryKey: "wheel", sku: null, label: "Rear-Left Wheel", role: "actuator", size: [26, wDia, wDia], position: [-len * 0.32, wheelY, -(wid / 2 + 18)], rotation: [0, 90, 0], notes: "" },
      { id: "wheel_rr", libraryKey: "wheel", sku: null, label: "Rear-Right Wheel", role: "actuator", size: [26, wDia, wDia], position: [-len * 0.32, wheelY, wid / 2 + 18], rotation: [0, 90, 0], notes: "" },
      { id: "motor", libraryKey: "n20_motor", sku: null, label: "Drive Motor", role: "actuator", size: [34, 14, 14], position: [-len * 0.2, deckY + 10, 0], rotation: [0, 0, 0], notes: "" },
      { id: "battery", libraryKey: "holder_18650", sku: null, label: "Battery Pack", role: "power", size: [76, 21, 22], position: [0, deckY + 13, 0], rotation: [0, 0, 0], notes: "" },
      { id: "rx", libraryKey: "esp32_devkit", sku: null, label: "Controller / Receiver", role: "controller", size: [52, 12, 28], position: [len * 0.22, deckY + 9, 0], rotation: [0, 0, 0], notes: "" }
    );
    connections.push(
      { from: "front_wing", to: "chassis", type: "bolt", note: "Front mount" },
      { from: "rear_wing", to: "chassis", type: "bolt", note: "Rear pylon" },
      { from: "shell", to: "chassis", type: "clip", note: "Body clips" },
      { from: "wheel_fl", to: "axle_f", type: "press-fit", note: "Hub" },
      { from: "wheel_fr", to: "axle_f", type: "press-fit", note: "Hub" },
      { from: "wheel_rl", to: "axle_r", type: "press-fit", note: "Hub" },
      { from: "wheel_rr", to: "axle_r", type: "press-fit", note: "Hub" },
      { from: "motor", to: "rx", type: "wire", note: "Drive leads" },
      { from: "battery", to: "rx", type: "wire", note: "Power lead" }
    );
    animations.push({ id: "spin_wheels", label: "Spin wheels", targets: ["wheel_fl", "wheel_fr", "wheel_rl", "wheel_rr"], kind: "rotate", axis: "z", speed: 2.5 });
    mates.push({ id: "m_shell", type: "attach", partId: "shell", targetId: "chassis", note: "Top deck" });

    return {
      archetypeId,
      params,
      mates,
      suggestionsAdded,
      spec: {
        specVersion: 1,
        title: opts.title ?? "Styled RC Car",
        summary: opts.subtitle ?? `RC car concept (${len}×${wid} mm) with front/rear wings, generic body shell, four wheels, drive motor, battery, and controller.`,
        units: "mm",
        assumptions: ["Concept model. Sizes are approximate.", "Uses generic wing plates, axles, and extruded body shell."],
        openQuestions: ["Want to add an SG90 steering servo for front wheels?"],
        parts,
        connections,
        animations,
      },
    };
  }

  // Shared clean parametric generator for rover_4wd, line_follower, robot_arm, pan_tilt, hexapod, generic
  if (archetypeId === "rover_4wd" || archetypeId === "line_follower") {
    const len = params.lengthMm!;
    const wid = params.widthMm!;
    const wDia = params.wheelDiaMm!;
    const wheelY = wDia / 2;
    const deckY = Math.max(24, wDia * 0.5);

    parts.push(
      { id: "chassis", libraryKey: archetypeId === "line_follower" ? "chassis_plate_acrylic" : "chassis_plate", sku: null, label: "Chassis Deck", role: "structure", generic: true, size: [len, 4, wid], position: [0, deckY, 0], rotation: [0, 0, 0], notes: "" },
      { id: "mcu", libraryKey: archetypeId === "line_follower" ? "raspberry_pi_pico" : "arduino_uno", sku: null, label: archetypeId === "line_follower" ? "Raspberry Pi Pico" : "Arduino Uno", role: "controller", size: archetypeId === "line_follower" ? [51, 6, 21] : [69, 14, 53], position: [0, deckY + 10, 0], rotation: [0, 0, 0], notes: "" },
      { id: "driver", libraryKey: "l298n", sku: null, label: "L298N Motor Driver", role: "driver", size: [43, 27, 43], position: [-len * 0.2, deckY + 16, 0], rotation: [0, 0, 0], notes: "" },
      { id: "battery", libraryKey: "holder_18650", sku: null, label: "18650 Battery Holder", role: "power", size: [76, 21, 22], position: [0, deckY - 12, 0], rotation: [0, 0, 0], notes: "" },
      { id: "sensor", libraryKey: archetypeId === "line_follower" ? "ir_obstacle" : "hc_sr04", sku: null, label: archetypeId === "line_follower" ? "IR Line Sensor" : "HC-SR04 Ultrasonic", role: "sensor", size: archetypeId === "line_follower" ? [32, 8, 14] : [45, 20, 15], position: [len * 0.44, deckY + 10, 0], rotation: [0, 90, 0], notes: "" }
    );
    const wheelXs = archetypeId === "rover_4wd" ? [len * 0.28, -len * 0.28] : [-len * 0.16];
    const wheelIds: string[] = [];
    wheelXs.forEach((wx, idx) => {
      for (const side of [-1, 1]) {
        const widId = `wheel_${idx}_${side < 0 ? "l" : "r"}`;
        wheelIds.push(widId);
        parts.push({ id: widId, libraryKey: "wheel", sku: null, label: `Wheel ${widId}`, role: "actuator", size: [24, wDia, wDia], position: [wx, wheelY, side * (wid / 2 + 14)], rotation: [0, 90, 0], notes: "" });
        connections.push({ from: widId, to: "chassis", type: "screw", note: "Motor mount" });
      }
    });
    if (archetypeId === "line_follower") {
      parts.push({ id: "caster", libraryKey: "caster_ball", sku: null, label: "Front Caster Ball", role: "actuator", generic: true, size: [22, deckY - 2, 22], position: [len * 0.34, (deckY - 2) / 2, 0], rotation: [0, 0, 0], notes: "" });
      connections.push({ from: "caster", to: "chassis", type: "screw", note: "Front balance wheel" });
    }
    connections.push(
      { from: "mcu", to: "chassis", type: "screw", note: "Standoffs" },
      { from: "driver", to: "chassis", type: "screw", note: "Standoffs" },
      { from: "driver", to: "mcu", type: "wire", note: "PWM + dir wires" },
      { from: "battery", to: "driver", type: "wire", note: "Power lead" },
      { from: "sensor", to: "mcu", type: "wire", note: "Signal wires" }
    );
    animations.push({ id: "drive_spin", label: "Drive wheels", targets: wheelIds, kind: "rotate", axis: "z", speed: 2.0 });

    return {
      archetypeId,
      params,
      mates,
      suggestionsAdded,
      spec: {
        specVersion: 1,
        title: opts.title ?? def.name,
        summary: opts.subtitle ?? `${def.description}`,
        units: "mm",
        assumptions: ["Concept model. Sizes are approximate."],
        openQuestions: ["Would you like a second deck for extra sensors?"],
        parts,
        connections,
        animations,
      },
    };
  }

  if (archetypeId === "robot_arm_2dof_3dof") {
    const baseD = params.baseDiaMm!;
    const l1 = params.link1LenMm!;
    const l2 = params.link2LenMm!;
    parts.push(
      { id: "base", libraryKey: "cylinder", sku: null, label: "Arm Base", role: "structure", generic: true, size: [baseD, 18, baseD], position: [0, 9, 0], rotation: [0, 0, 0], notes: "" },
      { id: "servo_base", libraryKey: "sg90_servo", sku: null, label: "Base Pan Servo", role: "actuator", size: [32, 28, 12], position: [0, 32, 0], rotation: [0, 0, 0], notes: "" },
      { id: "link1", libraryKey: "arm_link", sku: null, label: "Lower Arm Link", role: "structure", generic: true, size: [l1, 14, 18], position: [0, 32 + l1 / 2, 0], rotation: [0, 0, 90], notes: "" },
      { id: "servo_elbow", libraryKey: "sg90_servo", sku: null, label: "Elbow Servo", role: "actuator", size: [32, 28, 12], position: [0, 32 + l1, 0], rotation: [0, 0, 0], notes: "" },
      { id: "link2", libraryKey: "arm_link", sku: null, label: "Upper Arm Link", role: "structure", generic: true, size: [l2, 12, 16], position: [l2 / 2, 32 + l1, 0], rotation: [0, 0, 0], notes: "" },
      { id: "gripper", libraryKey: "gripper", sku: null, label: "Jaw Gripper", role: "actuator", generic: true, size: [46, 20, 38], position: [l2 + 18, 32 + l1, 0], rotation: [0, 90, 0], notes: "" },
      { id: "mcu", libraryKey: "arduino_uno", sku: null, label: "Arduino Uno Controller", role: "controller", size: [69, 14, 53], position: [-baseD * 0.65, 8, 0], rotation: [0, 0, 0], notes: "" }
    );
    connections.push(
      { from: "servo_base", to: "base", type: "screw", note: "Flange mount" },
      { from: "link1", to: "servo_base", type: "screw", note: "Servo horn" },
      { from: "servo_elbow", to: "link1", type: "screw", note: "Elbow bracket" },
      { from: "link2", to: "servo_elbow", type: "screw", note: "Servo horn" },
      { from: "gripper", to: "link2", type: "screw", note: "Wrist mount" },
      { from: "servo_base", to: "mcu", type: "wire", note: "PWM signal" },
      { from: "servo_elbow", to: "mcu", type: "wire", note: "PWM signal" }
    );
    animations.push({ id: "wave", label: "Oscillate elbow", targets: ["link2", "gripper"], kind: "oscillate", axis: "z", speed: 1.0 });
    return {
      archetypeId,
      params,
      mates,
      suggestionsAdded,
      spec: {
        specVersion: 1,
        title: opts.title ?? "Desktop Robot Arm",
        summary: opts.subtitle ?? def.description,
        units: "mm",
        assumptions: ["Concept model. Sizes are approximate."],
        openQuestions: ["Add a third wrist rotation servo?"],
        parts,
        connections,
        animations,
      },
    };
  }

  if (archetypeId === "pan_tilt_camera") {
    const baseS = params.baseSizeMm!;
    const mastH = params.mastHeightMm!;
    parts.push(
      { id: "base", libraryKey: "plate", sku: null, label: "Base Plate", role: "structure", generic: true, size: [baseS, 6, baseS], position: [0, 3, 0], rotation: [0, 0, 0], notes: "" },
      { id: "servo_pan", libraryKey: "sg90_servo", sku: null, label: "Pan Servo", role: "actuator", size: [32, 28, 12], position: [0, 20, 0], rotation: [0, 0, 0], notes: "" },
      { id: "bracket", libraryKey: "bracket_L", sku: null, label: "L-Bracket", role: "structure", generic: true, size: [30, mastH, 26], position: [0, 30 + mastH / 2, 0], rotation: [0, 0, 0], notes: "" },
      { id: "servo_tilt", libraryKey: "sg90_servo", sku: null, label: "Tilt Servo", role: "actuator", size: [32, 28, 12], position: [0, 30 + mastH - 8, 16], rotation: [0, 90, 0], notes: "" },
      { id: "cam", libraryKey: "fpv_camera", sku: null, label: "Camera Module", role: "sensor", size: [22, 22, 24], position: [0, 30 + mastH, 0], rotation: [0, 0, 0], notes: "" },
      { id: "mcu", libraryKey: "esp32_devkit", sku: null, label: "ESP32 Controller", role: "controller", size: [52, 12, 28], position: [0, 12, -baseS * 0.6], rotation: [0, 0, 0], notes: "" }
    );
    connections.push(
      { from: "servo_pan", to: "base", type: "screw", note: "" },
      { from: "bracket", to: "servo_pan", type: "screw", note: "" },
      { from: "servo_tilt", to: "bracket", type: "screw", note: "" },
      { from: "cam", to: "servo_tilt", type: "clip", note: "" },
      { from: "servo_pan", to: "mcu", type: "wire", note: "" }
    );
    animations.push({ id: "pan_scan", label: "Pan scan", targets: ["bracket", "cam"], kind: "oscillate", axis: "y", speed: 1.0 });
    return {
      archetypeId,
      params,
      mates,
      suggestionsAdded,
      spec: { specVersion: 1, title: opts.title ?? "Pan-Tilt Camera Rig", summary: opts.subtitle ?? def.description, units: "mm", assumptions: ["Concept model. Sizes are approximate."], openQuestions: [], parts, connections, animations },
    };
  }

  if (archetypeId === "hexapod_basic") {
    const bL = params.bodyLengthMm!;
    const bW = params.bodyWidthMm!;
    const legL = params.legLenMm!;
    parts.push(
      { id: "body", libraryKey: "chassis_plate", sku: null, label: "Hexapod Body", role: "structure", generic: true, size: [bL, 6, bW], position: [0, 42, 0], rotation: [0, 0, 0], notes: "" },
      { id: "mcu", libraryKey: "arduino_uno", sku: null, label: "Controller Board", role: "controller", size: [69, 14, 53], position: [0, 52, 0], rotation: [0, 0, 0], notes: "" },
      { id: "battery", libraryKey: "battery_lipo", sku: null, label: "LiPo Battery", role: "power", size: [70, 22, 32], position: [0, 28, 0], rotation: [0, 0, 0], notes: "" }
    );
    const xs = [-bL * 0.34, 0, bL * 0.34];
    xs.forEach((x, idx) => {
      for (const side of [-1, 1]) {
        const legId = `leg_${idx}_${side < 0 ? "l" : "r"}`;
        parts.push({ id: legId, libraryKey: "arm_link", sku: null, label: `Leg ${idx + 1}${side < 0 ? "L" : "R"}`, role: "actuator", generic: true, size: [legL, 12, 12], position: [x, 30, side * (bW / 2 + legL * 0.38)], rotation: [side * 35, 90, 0], notes: "" });
        connections.push({ from: legId, to: "body", type: "screw", note: "Hip servo" });
      }
    });
    connections.push({ from: "mcu", to: "body", type: "screw", note: "" }, { from: "battery", to: "mcu", type: "wire", note: "" });
    return {
      archetypeId,
      params,
      mates,
      suggestionsAdded,
      spec: { specVersion: 1, title: opts.title ?? "Basic Hexapod", summary: opts.subtitle ?? def.description, units: "mm", assumptions: ["Concept model. Sizes are approximate."], openQuestions: [], parts, connections, animations },
    };
  }

  // generic fallback
  const gw = params.baseWidthMm!;
  const gd = params.baseDepthMm!;
  parts.push(
    { id: "base", libraryKey: "plate", sku: null, label: "Base Plate", role: "structure", generic: true, size: [gw, 5, gd], position: [0, 2.5, 0], rotation: [0, 0, 0], notes: "" },
    { id: "body", libraryKey: "box", sku: null, label: "Main Module", role: "structure", generic: true, size: [gw * 0.55, 34, gd * 0.55], position: [0, 22, 0], rotation: [0, 0, 0], notes: "" }
  );
  connections.push({ from: "body", to: "base", type: "screw", note: "" });
  return {
    archetypeId: "generic",
    params,
    mates,
    suggestionsAdded,
    spec: {
      specVersion: 1,
      title: opts.title ?? "Custom Hardware Concept",
      summary: opts.subtitle ?? "Generic hardware concept built from placeholder shapes.",
      units: "mm",
      assumptions: ["Generic shapes used for custom enclosure/assembly. Sizes are approximate."],
      openQuestions: ["Which controller and sensors should be mounted on the base?"],
      parts,
      connections,
      animations,
    },
  };
}

export interface MassEstimate {
  totalMassG: number;
  centerOfGravityMm: [number, number, number];
  verified: false;
  thrustToWeightRatio: number | null;
}

export function estimateMassAndCG(
  spec: DesignSpec,
  motorThrustPerMotorG?: number | null
): MassEstimate {
  let totalMass = 0;
  let wx = 0;
  let wy = 0;
  let wz = 0;
  let motorCount = 0;

  for (const part of spec.parts) {
    const m = getEstimatedMassG(part.libraryKey);
    totalMass += m;
    wx += m * part.position[0];
    wy += m * part.position[1];
    wz += m * part.position[2];
    if (part.libraryKey === "motor_brushless" || part.libraryKey === "motor_coreless_8520") {
      motorCount += 1;
    }
  }

  const cg: [number, number, number] =
    totalMass > 0
      ? [Number((wx / totalMass).toFixed(1)), Number((wy / totalMass).toFixed(1)), Number((wz / totalMass).toFixed(1))]
      : [0, 0, 0];

  const thrustToWeightRatio =
    motorThrustPerMotorG && motorThrustPerMotorG > 0 && motorCount > 0 && totalMass > 0
      ? Number(((motorThrustPerMotorG * motorCount) / totalMass).toFixed(2))
      : null;

  return {
    totalMassG: Number(totalMass.toFixed(1)),
    centerOfGravityMm: cg,
    verified: false,
    thrustToWeightRatio,
  };
}

/**
 * Deterministic completeness, connectivity, clearance, CW/CCW, and mass checks.
 */
export function runArchetypeDesignChecks(
  spec: DesignSpec,
  archetypeId: ArchetypeId,
  motorThrustPerMotorG?: number | null
): { checks: DesignCheckItem[]; mass: MassEstimate } {
  const def = ARCHETYPES[archetypeId];
  const checks: DesignCheckItem[] = [];

  // 1. Required roles check
  const presentRoles = new Set<PartRole>(spec.parts.map((p) => p.role));
  const missingRoles = def.requiredRoles.filter((r) => !presentRoles.has(r));
  checks.push({
    id: "required_roles",
    label: "Required roles",
    status: missingRoles.length === 0 ? "pass" : "warn",
    detail:
      missingRoles.length === 0
        ? `All ${def.requiredRoles.length} required roles present.`
        : `Missing recommended role(s): ${missingRoles.join(", ")}.`,
  });

  // 2. Connectivity check
  const connected = new Set<string>();
  for (const c of spec.connections) {
    connected.add(c.from);
    connected.add(c.to);
  }
  const isolated = spec.parts.filter((p) => spec.parts.length > 1 && !connected.has(p.id));
  checks.push({
    id: "connectivity",
    label: "Assembly connectivity",
    status: isolated.length === 0 ? "pass" : "warn",
    detail:
      isolated.length === 0
        ? "Every part is connected in the assembly graph."
        : `Unconnected part(s): ${isolated.map((p) => p.label).join(", ")}.`,
    affectedPartIds: isolated.map((p) => p.id),
  });

  // 3. Quadcopter-specific checks: prop clearance & CW/CCW alternating spin
  if (archetypeId === "quadcopter") {
    const props = spec.parts.filter((p) => p.libraryKey === "propeller");
    let minGapMm = Infinity;
    const colliding: string[] = [];

    for (let i = 0; i < props.length; i++) {
      for (let j = i + 1; j < props.length; j++) {
        const a = props[i]!;
        const b = props[j]!;
        const dist = Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
        const rA = Math.max(a.size[0], a.size[2]) / 2;
        const rB = Math.max(b.size[0], b.size[2]) / 2;
        const gap = dist - (rA + rB);
        minGapMm = Math.min(minGapMm, gap);
        if (gap < 0) {
          colliding.push(a.id, b.id);
        }
      }
    }

    checks.push({
      id: "prop_clearance",
      label: "Propeller clearance",
      status: props.length < 4 ? "fail" : minGapMm >= 5 ? "pass" : minGapMm >= 0 ? "warn" : "fail",
      detail:
        props.length < 4
          ? `Expected 4 propellers, found ${props.length}.`
          : minGapMm >= 0
            ? `Minimum prop-to-prop gap: ≈ ${minGapMm.toFixed(1)} mm.`
            : `Propellers overlap by ≈ ${Math.abs(minGapMm).toFixed(1)} mm! Increase wheelbase or reduce prop diameter.`,
      affectedPartIds: Array.from(new Set(colliding)),
    });

    const cwCount = spec.animations.filter((a) => a.kind === "rotate" && a.speed > 0).length;
    const ccwCount = spec.animations.filter((a) => a.kind === "rotate" && a.speed < 0).length;
    checks.push({
      id: "cw_ccw_balance",
      label: "CW / CCW rotation",
      status: cwCount === 2 && ccwCount === 2 ? "pass" : "warn",
      detail:
        cwCount === 2 && ccwCount === 2
          ? "Balanced 2 CW / 2 CCW rotation pattern."
          : `Found ${cwCount} CW and ${ccwCount} CCW animated motors (expected 2 / 2).`,
    });

    // Disallowed part check (e.g. N20 motors)
    const badParts = spec.parts.filter((p) => p.libraryKey in def.disallowedLibraryKeys);
    checks.push({
      id: "part_suitability",
      label: "Part suitability",
      status: badParts.length === 0 ? "pass" : "fail",
      detail:
        badParts.length === 0
          ? "All parts are suitable for this archetype."
          : `Unsuitable part(s): ${badParts.map((p) => p.label).join(", ")}.`,
      affectedPartIds: badParts.map((p) => p.id),
    });
  }

  const mass = estimateMassAndCG(spec, motorThrustPerMotorG);
  checks.push({
    id: "mass_estimate",
    label: "Mass & CG estimate",
    status: "pass",
    detail: `≈ ${mass.totalMassG} g total · CG ≈ (${mass.centerOfGravityMm.join(", ")}) mm (estimate, unverified)${
      mass.thrustToWeightRatio !== null ? ` · T/W ≈ ${mass.thrustToWeightRatio}:1` : ""
    }`,
  });

  return { checks, mass };
}

/**
 * Repairs unsuitable parts for an archetype and appends missing essential quad parts
 * as clearly marked suggestions.
 */
export function repairAndCompleteSpecForArchetype(
  spec: DesignSpec,
  archetypeId: ArchetypeId
): { spec: DesignSpec; notes: string[] } {
  const def = ARCHETYPES[archetypeId];
  const notes: string[] = [];
  const nextParts: SpecPart[] = spec.parts.map((part) => {
    const rule = def.disallowedLibraryKeys[part.libraryKey];
    if (rule) {
      notes.push(`Replaced "${part.label}" (${part.libraryKey} → ${rule.replaceWith}): ${rule.reason}`);
      return {
        ...part,
        libraryKey: rule.replaceWith,
        generic: undefined,
        notes: `${part.notes ? part.notes + " · " : ""}${rule.reason}`.slice(0, 300),
      };
    }
    if (archetypeId === "quadcopter" && part.libraryKey === "esp32_devkit" && part.role === "controller") {
      notes.push("Note: ESP32 used as flight controller is hobby/educational only.");
      return {
        ...part,
        notes: `${part.notes ? part.notes + " · " : ""}Hobby/educational FC note`.slice(0, 300),
      };
    }
    return part;
  });

  const nextConns = [...spec.connections];
  const nextAnims = [...spec.animations];

  if (archetypeId === "quadcopter") {
    const propCount = nextParts.filter((p) => p.libraryKey === "propeller").length;
    if (propCount === 0) {
      const motors = nextParts.filter(
        (p) => p.libraryKey === "motor_brushless" || p.libraryKey === "motor_coreless_8520"
      );
      const count = motors.length > 0 ? motors.length : 4;
      for (let i = 0; i < count; i++) {
        const m = motors[i];
        const dir = i % 2 === 0 ? "CW" : "CCW";
        const pid = `sug_prop_${i + 1}`;
        nextParts.push({
          id: pid,
          libraryKey: "propeller",
          sku: null,
          label: `Suggested Prop ${i + 1} (${dir})`,
          role: "actuator",
          size: [127, 10, 127],
          position: m ? [m.position[0], m.position[1] + m.size[1] / 2 + 5, m.position[2]] : [i * 60 - 90, 50, 0],
          rotation: [0, 0, 0],
          notes: "Added automatically as suggestion",
        });
        if (m) nextConns.push({ from: pid, to: m.id, type: "bolt", note: "Suggested prop nut" });
        nextAnims.push({ id: `sug_spin_${i + 1}`, label: `Spin ${pid}`, targets: [pid], kind: "rotate", axis: "y", speed: dir === "CW" ? 6 : -6 });
      }
      notes.push(`Added: ${count} propellers (CW/CCW)`);
    }
    if (!nextParts.some((p) => p.role === "driver")) {
      nextParts.push({
        id: "sug_esc",
        libraryKey: "esc_4in1",
        sku: null,
        label: "Suggested 4-in-1 ESC",
        role: "driver",
        size: [36, 7, 36],
        position: [0, 26, 0],
        rotation: [0, 0, 0],
        notes: "Added automatically as suggestion",
      });
      notes.push("Added: 1 4-in-1 ESC");
    }
    if (!nextParts.some((p) => p.role === "power")) {
      nextParts.push({
        id: "sug_battery",
        libraryKey: "battery_lipo",
        sku: null,
        label: "Suggested 4S LiPo Battery",
        role: "power",
        size: [75, 32, 35],
        position: [0, 62, 0],
        rotation: [0, 0, 0],
        notes: "Added automatically as suggestion",
      });
      notes.push("Added: 1 LiPo battery");
    }
  }

  return {
    spec: {
      ...spec,
      parts: nextParts,
      connections: nextConns,
      animations: nextAnims,
      assumptions: [...spec.assumptions, ...notes].slice(0, 20),
    },
    notes,
  };
}
