import {
  ANIMATION_KINDS,
  AXES,
  CONNECTION_TYPES,
  PART_ROLES,
  specAnimationSchema,
  specConnectionSchema,
  specPartSchema,
  validateDesignSpec,
  type AnimationKind,
  type Axis,
  type ConnectionType,
  type DesignSpec,
  type NormalizationLogEntry,
  type PartRole,
  type ValidationIssue,
} from "./spec-schema";

const CONNECTION_TYPE_SET = new Set<string>(CONNECTION_TYPES);
const PART_ROLE_SET = new Set<string>(PART_ROLES);
const ANIMATION_KIND_SET = new Set<string>(ANIMATION_KINDS);
const AXIS_SET = new Set<string>(AXES);

/**
 * Case-insensitive alias table mapping common AI wording slips to canonical CONNECTION_TYPES.
 */
export const CONNECTION_TYPE_ALIASES: Record<string, ConnectionType> = {
  // screw
  screw: "screw",
  screwed: "screw",
  screws: "screw",
  m2: "screw",
  m3: "screw",
  m4: "screw",
  mount: "screw",
  mounted: "screw",
  mounting: "screw",
  mounts: "screw",
  attach: "screw",
  attached: "screw",
  fasten: "screw",
  fastened: "screw",
  fastener: "screw",
  fasteners: "screw",
  fix: "screw",
  fixed: "screw",
  bracket: "screw",
  standoff: "screw",
  thread: "screw",
  threaded: "screw",
  // bolt
  bolt: "bolt",
  bolted: "bolt",
  bolts: "bolt",
  nut: "bolt",
  nuts: "bolt",
  "nut-and-bolt": "bolt",
  "nut and bolt": "bolt",
  hex: "bolt",
  washer: "bolt",
  "machine-screw": "bolt",
  // glue
  glue: "glue",
  glued: "glue",
  adhesive: "glue",
  epoxy: "glue",
  superglue: "glue",
  hotglue: "glue",
  "hot-glue": "glue",
  "hot glue": "glue",
  ca: "glue",
  bond: "glue",
  bonded: "glue",
  cement: "glue",
  silicone: "glue",
  resin: "glue",
  // wire
  wire: "wire",
  wired: "wire",
  wiring: "wire",
  wires: "wire",
  jumper: "wire",
  jumpers: "wire",
  cable: "wire",
  cabled: "wire",
  cables: "wire",
  connect: "wire",
  connected: "wire",
  connection: "wire",
  lead: "wire",
  leads: "wire",
  harness: "wire",
  dupont: "wire",
  plug: "wire",
  plugged: "wire",
  connector: "wire",
  usb: "wire",
  pin: "wire",
  header: "wire",
  // solder
  solder: "solder",
  soldered: "solder",
  soldering: "solder",
  weld: "solder",
  welded: "solder",
  braze: "solder",
  brazed: "solder",
  tinned: "solder",
  "pcb-solder": "solder",
  // snap
  snap: "snap",
  snapped: "snap",
  "snap-fit": "snap",
  "snap fit": "snap",
  snapfit: "snap",
  click: "snap",
  clicked: "snap",
  latch: "snap",
  latched: "snap",
  // slot
  slot: "slot",
  slotted: "slot",
  slide: "slot",
  slid: "slot",
  "slide-in": "slot",
  groove: "slot",
  grooved: "slot",
  channel: "slot",
  tab: "slot",
  tabbed: "slot",
  insert: "slot",
  inserted: "slot",
  interlock: "slot",
  // clip
  clip: "clip",
  clipped: "clip",
  clips: "clip",
  clamp: "clip",
  clamped: "clip",
  "zip-tie": "clip",
  ziptie: "clip",
  "zip tie": "clip",
  "cable-tie": "clip",
  tie: "clip",
  tied: "clip",
  strap: "clip",
  strapped: "clip",
  retainer: "clip",
  // tape
  tape: "tape",
  taped: "tape",
  velcro: "tape",
  "double-sided": "tape",
  "double sided": "tape",
  "foam-tape": "tape",
  kapton: "tape",
  "electrical-tape": "tape",
  // hinge
  hinge: "hinge",
  hinged: "hinge",
  pivot: "hinge",
  pivoted: "hinge",
  axle: "hinge",
  joint: "hinge",
  swivel: "hinge",
  bearing: "hinge",
  // press-fit
  "press-fit": "press-fit",
  "press fit": "press-fit",
  pressfit: "press-fit",
  press: "press-fit",
  pressed: "press-fit",
  friction: "press-fit",
  "friction-fit": "press-fit",
  "friction fit": "press-fit",
  fit: "press-fit",
  interference: "press-fit",
  "push-fit": "press-fit",
  "push fit": "press-fit",
  // other
  other: "other",
  none: "other",
  custom: "other",
  misc: "other",
  unknown: "other",
};

export const PART_ROLE_ALIASES: Record<string, PartRole> = {
  controller: "controller",
  microcontroller: "controller",
  mcu: "controller",
  board: "controller",
  brain: "controller",
  receiver: "controller",
  radio: "controller",
  sensor: "sensor",
  detector: "sensor",
  imu: "sensor",
  ultrasonic: "sensor",
  actuator: "actuator",
  motor: "actuator",
  servo: "actuator",
  wheel: "actuator",
  wheels: "actuator",
  drive: "actuator",
  drivetrain: "actuator",
  driver: "driver",
  "motor-driver": "driver",
  "motor driver": "driver",
  esc: "driver",
  "h-bridge": "driver",
  power: "power",
  battery: "power",
  cell: "power",
  supply: "power",
  psu: "power",
  switch: "power",
  structure: "structure",
  structural: "structure",
  chassis: "structure",
  frame: "structure",
  body: "structure",
  shell: "structure",
  plate: "structure",
  wing: "structure",
  aero: "structure",
  aerodynamics: "structure",
  axle: "structure",
  enclosure: "structure",
  mount: "structure",
  fastener: "fastener",
  fasteners: "fastener",
  screw: "fastener",
  bolt: "fastener",
  nut: "fastener",
  standoff: "fastener",
  hardware: "fastener",
  wiring: "wiring",
  wire: "wiring",
  cable: "wiring",
  jumper: "wiring",
  connector: "wiring",
  prototype: "prototype",
  breadboard: "prototype",
  other: "other",
};

export const ANIMATION_KIND_ALIASES: Record<string, AnimationKind> = {
  rotate: "rotate",
  spin: "rotate",
  spinning: "rotate",
  turn: "rotate",
  revolve: "rotate",
  oscillate: "oscillate",
  sweep: "oscillate",
  swing: "oscillate",
  pan: "oscillate",
  steer: "oscillate",
  wiggle: "oscillate",
  bob: "bob",
  bounce: "bob",
  float: "bob",
  hover: "bob",
  slide: "slide",
  linear: "slide",
  move: "slide",
  shift: "slide",
};

export interface NormalizeResult {
  spec: unknown;
  normalizationLog: NormalizationLogEntry[];
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === "object" && !Array.isArray(v));
}

function toFiniteNumber(
  value: unknown,
  field: string,
  log: NormalizationLogEntry[]
): unknown {
  if (typeof value === "number") return value;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return value;
    // Strip trailing unit suffixes like "120mm", "12.5 mm"
    const stripped = trimmed.replace(/\s*(mm|cm|m|deg|°)\s*$/i, "");
    const num = Number(stripped);
    if (Number.isFinite(num)) {
      log.push({
        field,
        from: value,
        to: num,
        reason: "converted numeric string to number",
      });
      return num;
    }
  }
  return value;
}

function normalizeTuple3(
  value: unknown,
  field: string,
  log: NormalizationLogEntry[],
  unitMultiplier = 1,
  fallback?: [number, number, number]
): unknown {
  if (value === undefined && fallback) {
    log.push({ field, from: undefined, to: fallback, reason: "filled missing default tuple" });
    return fallback;
  }
  if (!Array.isArray(value) || value.length !== 3) return value;
  return value.map((item, idx) => {
    const converted = toFiniteNumber(item, `${field}.${idx}`, log);
    if (typeof converted === "number" && Number.isFinite(converted) && unitMultiplier !== 1) {
      const scaled = Number((converted * unitMultiplier).toFixed(3));
      log.push({
        field: `${field}.${idx}`,
        from: converted,
        to: scaled,
        reason: `converted unit slip using multiplier x${unitMultiplier}`,
      });
      return scaled;
    }
    return converted;
  });
}

function trimString(
  value: unknown,
  maxLen: number,
  field: string,
  log: NormalizationLogEntry[]
): unknown {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (trimmed.length > maxLen) {
    const sliced = trimmed.slice(0, maxLen);
    log.push({
      field,
      from: `${trimmed.slice(0, 40)}… (${trimmed.length} chars)`,
      to: `${sliced.slice(0, 40)}… (${sliced.length} chars)`,
      reason: `trimmed string to max length ${maxLen}`,
    });
    return sliced;
  }
  return trimmed;
}

export function normalizeConnectionType(rawType: unknown): {
  type: ConnectionType;
  unknownOriginal: string | null;
  mapped: boolean;
} {
  if (typeof rawType !== "string") {
    return { type: "other", unknownOriginal: rawType == null ? null : String(rawType), mapped: true };
  }
  const cleaned = rawType.trim().toLowerCase().replace(/[_]+/g, "-");
  if (!cleaned) {
    return { type: "wire", unknownOriginal: null, mapped: true };
  }
  if (CONNECTION_TYPE_SET.has(cleaned)) {
    return { type: cleaned as ConnectionType, unknownOriginal: null, mapped: rawType !== cleaned };
  }
  const aliased = CONNECTION_TYPE_ALIASES[cleaned] ?? CONNECTION_TYPE_ALIASES[cleaned.replace(/-/g, " ")];
  if (aliased) {
    return { type: aliased, unknownOriginal: null, mapped: true };
  }
  return { type: "other", unknownOriginal: rawType.trim(), mapped: true };
}

export function normalizePartRole(rawRole: unknown): {
  role: PartRole;
  mapped: boolean;
} {
  if (typeof rawRole !== "string" || !rawRole.trim()) {
    return { role: "other", mapped: true };
  }
  const cleaned = rawRole.trim().toLowerCase().replace(/[_]+/g, "-");
  if (PART_ROLE_SET.has(cleaned)) {
    return { role: cleaned as PartRole, mapped: rawRole !== cleaned };
  }
  const aliased = PART_ROLE_ALIASES[cleaned] ?? PART_ROLE_ALIASES[cleaned.replace(/-/g, " ")];
  if (aliased) {
    return { role: aliased, mapped: true };
  }
  return { role: "other", mapped: true };
}

export function normalizeAnimationKind(rawKind: unknown): {
  kind: AnimationKind;
  mapped: boolean;
} {
  if (typeof rawKind !== "string" || !rawKind.trim()) {
    return { kind: "rotate", mapped: true };
  }
  const cleaned = rawKind.trim().toLowerCase();
  if (ANIMATION_KIND_SET.has(cleaned)) {
    return { kind: cleaned as AnimationKind, mapped: rawKind !== cleaned };
  }
  const aliased = ANIMATION_KIND_ALIASES[cleaned];
  if (aliased) {
    return { kind: aliased, mapped: true };
  }
  return { kind: "rotate", mapped: true };
}

function appendNote(existingNote: string, addition: string, maxLen = 200): string {
  const base = existingNote.trim();
  const combined = base ? `${base} (${addition})` : addition;
  return combined.length > maxLen ? combined.slice(0, maxLen) : combined;
}

/**
 * Deterministic pre-validation normaliser. Never weakens schema safety checks:
 * sizes/positions/ids/library keys remain strictly checked by validateDesignSpec.
 */
export function normalizeSpec(rawJson: unknown): NormalizeResult {
  const log: NormalizationLogEntry[] = [];
  if (!isPlainObject(rawJson)) {
    return { spec: rawJson, normalizationLog: log };
  }

  const out: Record<string, unknown> = { ...rawJson };

  // Spec version
  if (out.specVersion === undefined || out.specVersion === null) {
    out.specVersion = 1;
    log.push({ field: "specVersion", from: rawJson.specVersion, to: 1, reason: "defaulted missing specVersion" });
  } else {
    const v = toFiniteNumber(out.specVersion, "specVersion", log);
    out.specVersion = v;
  }

  // Units & explicit unit-slip detection
  let unitMultiplier = 1;
  if (typeof out.units === "string") {
    const u = out.units.trim().toLowerCase();
    if (u === "cm" || u === "centimeter" || u === "centimeters") {
      unitMultiplier = 10;
      log.push({ field: "units", from: out.units, to: "mm", reason: "converted explicit cm units to mm (x10)" });
      out.units = "mm";
    } else if (u === "m" || u === "meter" || u === "meters") {
      unitMultiplier = 1000;
      log.push({ field: "units", from: out.units, to: "mm", reason: "converted explicit m units to mm (x1000)" });
      out.units = "mm";
    } else if (u === "millimeter" || u === "millimeters" || u === "millimetre" || u === "millimetres" || u === "mm") {
      if (out.units !== "mm") {
        log.push({ field: "units", from: out.units, to: "mm", reason: "normalized units string to mm" });
      }
      out.units = "mm";
    }
  } else if (out.units === undefined || out.units === null) {
    out.units = "mm";
    log.push({ field: "units", from: rawJson.units, to: "mm", reason: "defaulted missing units to mm" });
  }

  // Trim title & summary
  out.title = trimString(out.title, 120, "title", log);
  out.summary = trimString(out.summary, 600, "summary", log);

  // Missing optional arrays -> []
  for (const key of ["assumptions", "openQuestions", "connections", "animations"] as const) {
    if (out[key] === undefined || out[key] === null) {
      out[key] = [];
      log.push({ field: key, from: rawJson[key], to: [], reason: "defaulted missing optional array to []" });
    }
  }

  if (Array.isArray(out.assumptions)) {
    out.assumptions = out.assumptions
      .filter((a): a is string => typeof a === "string" && a.trim().length > 0)
      .map((a, i) => trimString(a, 240, `assumptions.${i}`, log))
      .slice(0, 20);
  }
  if (Array.isArray(out.openQuestions)) {
    out.openQuestions = out.openQuestions
      .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
      .map((q, i) => trimString(q, 240, `openQuestions.${i}`, log))
      .slice(0, 10);
  }

  // Parts normalization + duplicate id suffixing
  if (Array.isArray(out.parts)) {
    const usedIds = new Set<string>();
    out.parts = out.parts.map((rawPart, i) => {
      if (!isPlainObject(rawPart)) return rawPart;
      const p: Record<string, unknown> = { ...rawPart };

      if (typeof p.id === "string") {
        let candidate = p.id.trim();
        if (usedIds.has(candidate)) {
          let suffix = 2;
          while (usedIds.has(`${candidate}_${suffix}`)) suffix++;
          const deduped = `${candidate}_${suffix}`.slice(0, 40);
          log.push({
            field: `parts.${i}.id`,
            from: p.id,
            to: deduped,
            reason: "suffixed duplicate part id",
          });
          candidate = deduped;
        }
        usedIds.add(candidate);
        p.id = candidate;
      }

      if (typeof p.libraryKey === "string") {
        const keyTrimmed = p.libraryKey.trim();
        if (keyTrimmed !== p.libraryKey) {
          log.push({ field: `parts.${i}.libraryKey`, from: p.libraryKey, to: keyTrimmed, reason: "trimmed libraryKey" });
        }
        p.libraryKey = keyTrimmed;
      }

      // SKUs are strictly null from planner; server populates from catalogue
      if (p.sku === undefined) {
        p.sku = null;
      }

      p.label = trimString(p.label, 80, `parts.${i}.label`, log);
      p.notes = typeof p.notes === "string" ? trimString(p.notes, 300, `parts.${i}.notes`, log) : "";

      const roleNorm = normalizePartRole(p.role);
      if (roleNorm.mapped) {
        log.push({
          field: `parts.${i}.role`,
          from: p.role,
          to: roleNorm.role,
          reason: roleNorm.role === "other" ? "mapped unknown role to other" : "mapped role alias",
        });
      }
      p.role = roleNorm.role;

      p.size = normalizeTuple3(p.size, `parts.${i}.size`, log, unitMultiplier);
      p.position = normalizeTuple3(p.position, `parts.${i}.position`, log, unitMultiplier);
      p.rotation = normalizeTuple3(p.rotation, `parts.${i}.rotation`, log, 1, [0, 0, 0]);

      return p;
    });
  }

  // Connections normalization
  if (Array.isArray(out.connections)) {
    out.connections = out.connections.map((rawConn, i) => {
      if (!isPlainObject(rawConn)) return rawConn;
      const c: Record<string, unknown> = { ...rawConn };
      if (typeof c.from === "string") c.from = c.from.trim();
      if (typeof c.to === "string") c.to = c.to.trim();
      let noteStr = typeof c.note === "string" ? c.note.trim() : "";

      const connNorm = normalizeConnectionType(c.type);
      if (connNorm.mapped) {
        log.push({
          field: `connections.${i}.type`,
          from: c.type,
          to: connNorm.type,
          reason: connNorm.unknownOriginal
            ? `unknown connection type "${connNorm.unknownOriginal}" mapped to other`
            : "mapped connection type alias",
        });
      }
      c.type = connNorm.type;
      if (connNorm.unknownOriginal) {
        noteStr = appendNote(noteStr, `Original type: ${connNorm.unknownOriginal}`, 200);
      }
      c.note = trimString(noteStr, 200, `connections.${i}.note`, log);
      return c;
    });
  }

  // Animations normalization
  if (Array.isArray(out.animations)) {
    out.animations = out.animations.map((rawAnim, i) => {
      if (!isPlainObject(rawAnim)) return rawAnim;
      const a: Record<string, unknown> = { ...rawAnim };
      if (typeof a.id === "string") a.id = a.id.trim();
      a.label = trimString(a.label, 80, `animations.${i}.label`, log);

      const kindNorm = normalizeAnimationKind(a.kind);
      if (kindNorm.mapped) {
        log.push({
          field: `animations.${i}.kind`,
          from: a.kind,
          to: kindNorm.kind,
          reason: "mapped animation kind alias",
        });
      }
      a.kind = kindNorm.kind;

      if (typeof a.axis === "string") {
        const ax = a.axis.trim().toLowerCase();
        if (AXIS_SET.has(ax)) {
          if (ax !== a.axis) {
            log.push({ field: `animations.${i}.axis`, from: a.axis, to: ax, reason: "lowercased animation axis" });
          }
          a.axis = ax as Axis;
        }
      } else if (a.axis === undefined) {
        a.axis = "x";
      }

      if (a.speed !== undefined) {
        a.speed = toFiniteNumber(a.speed, `animations.${i}.speed`, log);
      }

      return a;
    });
  }

  return { spec: out, normalizationLog: log };
}

/**
 * Formats validation issues into clear plain-language lines for the AI repair prompt.
 */
export function formatValidationErrorsPlain(errors: ValidationIssue[]): string[] {
  return errors.map((e) => {
    const loc = e.path && e.path !== "root" ? `At ${e.path}` : "In the design spec";
    return `${loc}: ${e.message}`;
  });
}

/**
 * Partial salvage: only runs when ALL parts and their IDs/libraryKeys are valid.
 * Drops invalid connections, animations, or notes instead of rejecting the whole concept.
 */
export function tryPartialSalvage(
  candidate: unknown,
  knownLibraryKeys?: Set<string>
): { ok: true; spec: DesignSpec; droppedSummary: string[]; normalizationLog: NormalizationLogEntry[] } | { ok: false } {
  const { spec: normalized, normalizationLog } = normalizeSpec(candidate);
  if (!isPlainObject(normalized) || !Array.isArray(normalized.parts) || normalized.parts.length === 0) {
    return { ok: false };
  }

  // Strict check: ALL parts must be valid individually and have unique IDs.
  const validPartIds = new Set<string>();
  const validParts: unknown[] = [];
  for (const rawPart of normalized.parts) {
    const parsedPart = specPartSchema.safeParse(rawPart);
    if (!parsedPart.success) {
      return { ok: false };
    }
    if (knownLibraryKeys && !knownLibraryKeys.has(parsedPart.data.libraryKey)) {
      return { ok: false };
    }
    if (validPartIds.has(parsedPart.data.id)) {
      return { ok: false };
    }
    validPartIds.add(parsedPart.data.id);
    validParts.push(parsedPart.data);
  }

  const droppedSummary: string[] = [];

  // Filter connections
  const keptConnections: unknown[] = [];
  let droppedConnections = 0;
  if (Array.isArray(normalized.connections)) {
    for (const rawConn of normalized.connections) {
      const parsedConn = specConnectionSchema.safeParse(rawConn);
      if (
        parsedConn.success &&
        validPartIds.has(parsedConn.data.from) &&
        validPartIds.has(parsedConn.data.to)
      ) {
        keptConnections.push(parsedConn.data);
      } else {
        droppedConnections++;
      }
    }
  }
  if (droppedConnections > 0) {
    droppedSummary.push(
      `Dropped ${droppedConnections} invalid connection ${droppedConnections === 1 ? "entry" : "entries"}`
    );
  }

  // Filter animations
  const keptAnimations: unknown[] = [];
  const seenAnimIds = new Set<string>();
  let droppedAnimations = 0;
  if (Array.isArray(normalized.animations)) {
    for (const rawAnim of normalized.animations) {
      const parsedAnim = specAnimationSchema.safeParse(rawAnim);
      if (
        parsedAnim.success &&
        !seenAnimIds.has(parsedAnim.data.id) &&
        parsedAnim.data.targets.every((t) => validPartIds.has(t))
      ) {
        seenAnimIds.add(parsedAnim.data.id);
        keptAnimations.push(parsedAnim.data);
      } else {
        droppedAnimations++;
      }
    }
  }
  if (droppedAnimations > 0) {
    droppedSummary.push(
      `Dropped ${droppedAnimations} invalid animation ${droppedAnimations === 1 ? "entry" : "entries"}`
    );
  }

  // Filter notes (assumptions & openQuestions)
  const keptAssumptions = Array.isArray(normalized.assumptions)
    ? normalized.assumptions.filter((a): a is string => typeof a === "string" && a.trim().length > 0 && a.trim().length <= 240)
    : [];
  const keptQuestions = Array.isArray(normalized.openQuestions)
    ? normalized.openQuestions.filter((q): q is string => typeof q === "string" && q.trim().length > 0 && q.trim().length <= 240)
    : [];

  const mergedAssumptions = [...keptAssumptions, ...droppedSummary].slice(0, 20);

  const salvagedCandidate = {
    ...normalized,
    parts: validParts,
    connections: keptConnections,
    animations: keptAnimations,
    assumptions: mergedAssumptions,
    openQuestions: keptQuestions.slice(0, 10),
  };

  const revalidated = validateDesignSpec(salvagedCandidate, knownLibraryKeys);
  if (!revalidated.ok) {
    return { ok: false };
  }

  for (const msg of droppedSummary) {
    normalizationLog.push({
      field: "salvage",
      from: "invalid entries",
      to: "dropped",
      reason: msg,
    });
  }

  return {
    ok: true,
    spec: revalidated.spec,
    droppedSummary,
    normalizationLog,
  };
}

const ROLE_PRIORITY: Record<PartRole, number> = {
  structure: 10,
  controller: 9,
  driver: 8,
  power: 7,
  actuator: 6,
  sensor: 5,
  prototype: 4,
  wiring: 3,
  fastener: 2,
  other: 1,
};

function clampFinite(val: unknown, min: number, max: number, fallback: number): { value: number; clamped: boolean } {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num)) {
    return { value: fallback, clamped: true };
  }
  if (num < min) return { value: min, clamped: true };
  if (num > max) return { value: max, clamped: true };
  return { value: Number(num.toFixed(2)), clamped: false };
}

function pickGenericPrimitiveForKey(rawKey: string): "box" | "cylinder" | "plate" | "sphere" | "tube" {
  const k = rawKey.toLowerCase();
  if (/(plate|panel|board|deck|sheet|floor|base|wing|splitter|shield)/.test(k)) return "plate";
  if (/(tube|pipe|hose|rod|shaft|pole|mast|antenna|strut|axle)/.test(k)) return "tube";
  if (/(wheel|motor|cylinder|can|pump|drum|tank|bottle|cup|roller|bearing|gear|buzzer|knob)/.test(k)) return "cylinder";
  if (/(ball|sphere|dome|caster|bulb|globe)/.test(k)) return "sphere";
  return "box";
}

function humanizeKey(rawKey: string): string {
  return rawKey
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .slice(0, 60);
}

/**
 * Per-item salvage: repairs or drops invalid individual items so one bad item
 * never sinks an entire DesignSpec.
 * - Unknown libraryKeys become generic primitives with original name kept in label/notes.
 * - Out-of-range sizes/positions/rotations are clamped with an assumption note.
 * - Duplicate IDs are suffixed.
 * - Over-limit part counts keep the highest-priority parts by role with an assumption note.
 * - Invalid connections and animations are dropped with an assumption note.
 */
export function salvageSpecItems(
  candidate: unknown,
  knownLibraryKeys: Set<string>,
  opts: { maxParts?: number; fallbackTitle?: string; fallbackSummary?: string } = {}
): {
  ok: true;
  spec: DesignSpec;
  salvageNotes: string[];
  normalizationLog: NormalizationLogEntry[];
} | { ok: false; reason: string } {
  const maxParts = opts.maxParts ?? 60;
  const { spec: normalized, normalizationLog } = normalizeSpec(candidate);
  if (!isPlainObject(normalized) || !Array.isArray(normalized.parts) || normalized.parts.length === 0) {
    return { ok: false, reason: "No parts array present in planner output." };
  }

  const salvageNotes: string[] = [];
  const usedIds = new Set<string>();
  const unknownKeyLabels: string[] = [];
  let clampedSizes = 0;
  let clampedPositions = 0;
  let droppedParts = 0;

  const builtParts: Array<ReturnType<typeof specPartSchema.parse>> = [];

  for (let i = 0; i < normalized.parts.length; i++) {
    const raw = normalized.parts[i];
    if (!isPlainObject(raw)) {
      droppedParts++;
      continue;
    }

    // Safe ID
    let id = typeof raw.id === "string" ? raw.id.trim().replace(/[^a-zA-Z0-9_-]+/g, "_") : `p${i + 1}`;
    if (!id) id = `p${i + 1}`;
    id = id.slice(0, 36);
    if (usedIds.has(id)) {
      let sfx = 2;
      while (usedIds.has(`${id}_${sfx}`.slice(0, 40))) sfx++;
      id = `${id}_${sfx}`.slice(0, 40);
    }
    usedIds.add(id);

    // Library key (never reject unknown keys — turn into generic shape with original label)
    const rawKey = typeof raw.libraryKey === "string" && raw.libraryKey.trim()
      ? raw.libraryKey.trim()
      : "box";
    let finalKey = rawKey;
    let isGeneric = raw.generic === true;
    const label =
      typeof raw.label === "string" && raw.label.trim().length > 0
        ? raw.label.trim().slice(0, 80)
        : humanizeKey(rawKey) || `Part ${i + 1}`;
    let notes = typeof raw.notes === "string" ? raw.notes.trim().slice(0, 300) : "";

    if (!knownLibraryKeys.has(rawKey)) {
      const prim = pickGenericPrimitiveForKey(rawKey);
      finalKey = prim;
      isGeneric = true;
      if (!label.toLowerCase().includes(rawKey.toLowerCase().replace(/[_-]+/g, " "))) {
        notes = appendNote(notes, `Placeholder for "${humanizeKey(rawKey)}"`, 300);
      }
      unknownKeyLabels.push(rawKey);
      normalizationLog.push({
        field: `parts.${i}.libraryKey`,
        from: rawKey,
        to: prim,
        reason: `unknown libraryKey converted to generic "${prim}"`,
      });
    }

    // Role
    const role = normalizePartRole(raw.role).role;

    // Size [1, 2000]
    const rawSize = Array.isArray(raw.size) ? raw.size : [40, 20, 30];
    const s0 = clampFinite(rawSize[0], 1, 2000, 40);
    const s1 = clampFinite(rawSize[1], 1, 2000, 20);
    const s2 = clampFinite(rawSize[2], 1, 2000, 30);
    if (s0.clamped || s1.clamped || s2.clamped) {
      clampedSizes++;
      normalizationLog.push({
        field: `parts.${i}.size`,
        from: raw.size,
        to: [s0.value, s1.value, s2.value],
        reason: "clamped out-of-range size to [1, 2000] mm",
      });
    }

    // Position [-5000, 5000]
    const rawPos = Array.isArray(raw.position) ? raw.position : [i * 30 - 60, s1.value / 2, 0];
    const p0 = clampFinite(rawPos[0], -5000, 5000, 0);
    const p1 = clampFinite(rawPos[1], -5000, 5000, s1.value / 2);
    const p2 = clampFinite(rawPos[2], -5000, 5000, 0);
    if (p0.clamped || p1.clamped || p2.clamped) {
      clampedPositions++;
    }

    // Rotation [-3600, 3600]
    const rawRot = Array.isArray(raw.rotation) ? raw.rotation : [0, 0, 0];
    const r0 = clampFinite(rawRot[0], -3600, 3600, 0).value;
    const r1 = clampFinite(rawRot[1], -3600, 3600, 0).value;
    const r2 = clampFinite(rawRot[2], -3600, 3600, 0).value;

    const partObj = {
      id,
      libraryKey: finalKey,
      sku: null,
      label,
      role,
      ...(isGeneric ? { generic: true } : {}),
      size: [s0.value, s1.value, s2.value] as [number, number, number],
      position: [p0.value, p1.value, p2.value] as [number, number, number],
      rotation: [r0, r1, r2] as [number, number, number],
      notes,
    };
    const parsedPart = specPartSchema.safeParse(partObj);
    if (parsedPart.success) {
      builtParts.push(parsedPart.data);
    } else {
      droppedParts++;
    }
  }

  if (builtParts.length === 0) {
    return { ok: false, reason: "No salvageable parts found in planner output." };
  }

  // Part-count control: prioritize structurally important parts by role
  let finalParts = builtParts;
  if (builtParts.length > maxParts) {
    const scored = builtParts.map((part, idx) => ({
      part,
      idx,
      score: ROLE_PRIORITY[part.role] ?? 1,
    }));
    scored.sort((a, b) => b.score - a.score || a.idx - b.idx);
    const kept = scored.slice(0, maxParts).sort((a, b) => a.idx - b.idx);
    const droppedCount = builtParts.length - kept.length;
    finalParts = kept.map((k) => k.part);
    salvageNotes.push(
      `Kept the ${maxParts} most important parts and dropped ${droppedCount} extra detail part${droppedCount === 1 ? "" : "s"} to stay within the concept limit.`
    );
  }

  if (unknownKeyLabels.length > 0) {
    const sample = Array.from(new Set(unknownKeyLabels)).slice(0, 4).join(", ");
    salvageNotes.push(
      `Represented custom part${unknownKeyLabels.length === 1 ? "" : "s"} (${sample}) using generic placeholder shapes.`
    );
  }
  if (clampedSizes > 0) {
    salvageNotes.push(
      `Adjusted ${clampedSizes} part size${clampedSizes === 1 ? "" : "s"} to stay within valid concept dimensions (1–2000 mm).`
    );
  }
  if (clampedPositions > 0) {
    salvageNotes.push(
      `Adjusted ${clampedPositions} part position${clampedPositions === 1 ? "" : "s"} to stay within the workspace bounds.`
    );
  }
  if (droppedParts > 0) {
    salvageNotes.push(`Skipped ${droppedParts} incomplete part entr${droppedParts === 1 ? "y" : "ies"}.`);
  }

  const validIds = new Set(finalParts.map((p) => p.id));

  // Filter connections
  const keptConnections: Array<ReturnType<typeof specConnectionSchema.parse>> = [];
  let droppedConns = 0;
  if (Array.isArray(normalized.connections)) {
    for (const rawConn of normalized.connections) {
      const parsedConn = specConnectionSchema.safeParse(rawConn);
      if (
        parsedConn.success &&
        validIds.has(parsedConn.data.from) &&
        validIds.has(parsedConn.data.to)
      ) {
        keptConnections.push(parsedConn.data);
      } else {
        droppedConns++;
      }
    }
  }
  if (droppedConns > 0) {
    salvageNotes.push(
      `Skipped ${droppedConns} invalid connection${droppedConns === 1 ? "" : "s"}.`
    );
  }

  // Filter animations
  const keptAnimations: Array<ReturnType<typeof specAnimationSchema.parse>> = [];
  const seenAnimIds = new Set<string>();
  let droppedAnims = 0;
  if (Array.isArray(normalized.animations)) {
    for (const rawAnim of normalized.animations) {
      const parsedAnim = specAnimationSchema.safeParse(rawAnim);
      if (
        parsedAnim.success &&
        !seenAnimIds.has(parsedAnim.data.id) &&
        parsedAnim.data.targets.every((t) => validIds.has(t))
      ) {
        seenAnimIds.add(parsedAnim.data.id);
        keptAnimations.push(parsedAnim.data);
      } else {
        droppedAnims++;
      }
    }
  }
  if (droppedAnims > 0) {
    salvageNotes.push(
      `Skipped ${droppedAnims} invalid animation${droppedAnims === 1 ? "" : "s"}.`
    );
  }

  const title =
    typeof normalized.title === "string" && normalized.title.trim().length >= 2
      ? normalized.title.trim().slice(0, 120)
      : (opts.fallbackTitle ?? "Concept Design").slice(0, 120);
  const summary =
    typeof normalized.summary === "string" && normalized.summary.trim().length >= 2
      ? normalized.summary.trim().slice(0, 600)
      : (opts.fallbackSummary ?? `Concept model for ${title}. Sizes are approximate.`).slice(0, 600);

  const existingAssumptions = Array.isArray(normalized.assumptions)
    ? normalized.assumptions.filter(
        (a): a is string => typeof a === "string" && a.trim().length > 0 && a.trim().length <= 240
      )
    : [];
  const existingQuestions = Array.isArray(normalized.openQuestions)
    ? normalized.openQuestions.filter(
        (q): q is string => typeof q === "string" && q.trim().length > 0 && q.trim().length <= 240
      )
    : [];

  const mergedSpecCandidate = {
    specVersion: 1 as const,
    title,
    summary,
    units: "mm" as const,
    assumptions: Array.from(new Set([...existingAssumptions, ...salvageNotes])).slice(0, 20),
    openQuestions: existingQuestions.slice(0, 10),
    parts: finalParts,
    connections: keptConnections.slice(0, 120),
    animations: keptAnimations.slice(0, 20),
  };

  const revalidated = validateDesignSpec(mergedSpecCandidate, knownLibraryKeys);
  if (!revalidated.ok) {
    return {
      ok: false,
      reason: revalidated.errors.map((e) => `${e.path}: ${e.message}`).join("; "),
    };
  }

  for (const note of salvageNotes) {
    normalizationLog.push({
      field: "salvage",
      from: "invalid item",
      to: "repaired/dropped",
      reason: note,
    });
  }

  return {
    ok: true,
    spec: revalidated.spec,
    salvageNotes,
    normalizationLog,
  };
}
