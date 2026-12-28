import type { DesignSpec, SpecDiffSummary } from "./spec-schema";
import { diffDesignSpecs } from "./spec-schema";
import { computeSpecFingerprint, SHAPE_COLOR_PALETTE, validateAndFixShapes, type FreeformShape } from "./spec-v2";
import {
  buildExtraShapes,
  getAllowedExtrasForFamily,
  isExtraAllowedForFamily,
  isExtraShapeId,
  type ExtraAnchorMetrics,
} from "./variants/extras";
import { runDeterministicCritic } from "./critic";
import { buildBriefFromIdea } from "./brief";
import { executeEnhanceChecklist, parseEnhanceChecklist } from "./enhance";
import type { ExtraKind } from "./variants/types";

export interface SpecEditResult {
  ok: boolean;
  spec: DesignSpec;
  diff: SpecDiffSummary;
  changed: boolean;
  noFurtherImprovements?: boolean;
  summary: string;
  cannotDoReason?: string;
}

const COLOR_MAP: Record<string, { token: string; label: string }> = {
  red: { token: "crimson", label: "red" },
  crimson: { token: "crimson", label: "crimson" },
  blue: { token: "cobalt", label: "blue" },
  cobalt: { token: "cobalt", label: "blue" },
  black: { token: "stealth", label: "black" },
  stealth: { token: "stealth", label: "black" },
  dark: { token: "dark", label: "dark charcoal" },
  silver: { token: "silver", label: "silver" },
  grey: { token: "slate", label: "grey" },
  gray: { token: "slate", label: "grey" },
  slate: { token: "slate", label: "slate grey" },
  white: { token: "pearl", label: "white" },
  pearl: { token: "pearl", label: "pearl white" },
  green: { token: "olive", label: "green" },
  olive: { token: "olive", label: "olive green" },
  yellow: { token: "amber", label: "yellow/amber" },
  amber: { token: "amber", label: "amber" },
  orange: { token: "amber", label: "orange/amber" },
  teal: { token: "teal", label: "teal" },
  copper: { token: "copper", label: "copper" },
  carbon: { token: "carbon", label: "carbon black" },
};

function getAssemblyMetrics(spec: DesignSpec, ignoreExtras = false): ExtraAnchorMetrics & { topY: number } {
  let maxLen = 200;
  let maxWid = 110;
  let hullTopY = 52;
  let turretTopY = 82;
  let turretX = 0;
  let turretRadius = 42;
  let minY = 0;
  let baseSumY = 0;
  let baseCount = 0;

  const xs: number[] = [];
  const zs: number[] = [];
  const ys: number[] = [];
  const baseShapes = (spec.shapes ?? []).filter((s) => !ignoreExtras || !isExtraShapeId(s.id));

  for (const p of spec.parts) {
    xs.push(p.position[0] - p.size[0] / 2, p.position[0] + p.size[0] / 2);
    ys.push(p.position[1] + p.size[1] / 2);
    zs.push(p.position[2] - p.size[2] / 2, p.position[2] + p.size[2] / 2);
    if (p.position[1] - p.size[1] / 2 < minY) minY = p.position[1] - p.size[1] / 2;
    baseSumY += p.position[1];
    baseCount += 1;
  }
  let hullFound = false;
  let turretFound = false;
  for (const s of baseShapes) {
    xs.push(s.position[0] - s.size[0] / 2, s.position[0] + s.size[0] / 2);
    const sTop = s.position[1] + s.size[1] / 2;
    ys.push(sTop);
    zs.push(s.position[2] - s.size[2] / 2, s.position[2] + s.size[2] / 2);
    baseSumY += s.position[1];
    baseCount += 1;

    const g = s.group.toLowerCase();
    if (/^(hull|body|chassis|frame|fuselage|palm)$/.test(g)) {
      hullTopY = hullFound ? Math.max(hullTopY, sTop) : sTop;
      hullFound = true;
    }
    if (/^(turret|cabin)$/.test(g) && !/antenna|hatch/.test(s.id)) {
      turretTopY = turretFound ? Math.max(turretTopY, sTop) : sTop;
      if (!turretFound || /turret_shell|casemate_shell|cabin/.test(s.id)) {
        turretX = s.position[0];
        turretRadius = Math.max(18, Math.min(s.size[0], s.size[2]) / 2);
      }
      turretFound = true;
    }
  }
  if (xs.length >= 2) maxLen = Math.max(80, Math.round(Math.max(...xs) - Math.min(...xs)));
  if (zs.length >= 2) maxWid = Math.max(60, Math.round(Math.max(...zs) - Math.min(...zs)));
  const topY = ys.length >= 1 ? Math.max(30, Math.round(Math.max(...ys))) : 56;
  if (!hullFound) hullTopY = topY;
  if (!turretFound) turretTopY = hullTopY;
  const bodyColor =
    baseShapes.find((s) => s.materialRole === "body" && s.colorToken in SHAPE_COLOR_PALETTE)?.colorToken ??
    "dark";

  return {
    lengthMm: maxLen,
    widthMm: maxWid,
    topY,
    hullTopY: Math.round(hullTopY),
    turretTopY: Math.round(turretTopY),
    turretX,
    turretRadius,
    bodyCenterY: Math.round(baseCount > 0 ? baseSumY / baseCount : hullTopY * 0.55),
    baseY: Math.max(8, Math.round(minY + 12)),
    colorToken: bodyColor,
  };
}

const EXTRA_PRESENCE_RE: Record<ExtraKind, RegExp> = {
  vent: /\bvent\b|enh_vent/i,
  spoiler: /\bspoiler\b|\brear wing blade\b|enh_spoiler/i,
  scoop: /\bscoop\b|enh_scoop/i,
  light_bar: /\blight bar\b|\bled strip\b|enh_light_bar/i,
  skirt: /\baero skirt\b|enh_skirt/i,
  bumper: /\bbumper\b|enh_bumper/i,
  antenna: /\bantenna\b|enh_antenna/i,
  fin: /\btail fin\b|\baero fin\b|enh_fin/i,
  canopy: /\bcanopy\b|enh_canopy/i,
  guard: /\bcollar ring\b|\bprotective guard ring\b|enh_guard/i,
  reactive_armor: /\breactive armor\b|\bera block\b|enh_reactive_armor/i,
  tank_side_skirts: /\btrack side skirt\b|enh_tank_side_skirts/i,
  smoke_launchers: /\bsmoke launcher\b|enh_smoke_launchers/i,
  commander_cupola: /\bcupola\b|enh_commander_cupola/i,
  spare_tracks: /\bspare track\b|enh_spare_tracks/i,
  tow_hooks: /\btow hook\b|enh_tow_hooks/i,
  searchlight: /\bsearchlight\b|enh_searchlight/i,
  landing_skids: /\blanding skid\b|enh_landing_skids/i,
  camera_mount: /\bcamera pod\b|\bgimbal\b|enh_camera_mount/i,
  prop_guards: /\bprop guard\b|enh_prop_guards/i,
  underwing_pods: /\bunderwing\b|enh_underwing_pods/i,
  pitot_probe: /\bpitot\b|enh_pitot_probe/i,
  deck_rails: /\bgrab rail\b|\bdeck rail\b|enh_deck_rails/i,
  buoyancy_fenders: /\bhull fender\b|enh_buoyancy_fenders/i,
  cable_clips: /\bcable routing clip\b|enh_cable_clips/i,
  wrist_pad: /\bwrist pad\b|enh_wrist_pad/i,
  grip_pads: /\bgrip pad\b|enh_grip_pads/i,
  sensor_mast: /\bsensor mast\b|enh_sensor_mast/i,
  structural_brace: /\bgusset brace\b|enh_structural_brace/i,
};

function hasExtraKind(spec: DesignSpec, kind: ExtraKind): boolean {
  const re = EXTRA_PRESENCE_RE[kind];
  const corpus = [
    ...(spec.shapes ?? []).map((s) => `${s.id} ${s.label}`),
    ...spec.parts.map((p) => `${p.id} ${p.label}`),
  ].join(" ");
  return re.test(corpus);
}

export interface EnhanceAddition {
  kind: ExtraKind;
  label: string;
  reason: string;
  mountsOn: string;
}

/**
 * Family-aware, validated Enhance pass:
 * - Strictly filters extras to `allowedFamilies` (+ `allowedVariants`).
 * - Anchors every added shape onto the BASE assembly (never stacked onto prior extras!).
 * - Caps at <= 6 additions (default 2-3 per click so iterative Enhance progresses honestly).
 * - Blocks duplicates and unknown-family car extras; reports "No further improvements found" when exhausted.
 */
export function enhanceDesignSpec(
  spec: DesignSpec,
  options: { focus?: string; maxAdditions?: number } = {}
): SpecEditResult & { additions: EnhanceAddition[] } {
  // If user entered a concrete checklist request (color/resize/remove/multi-part/impossible),
  // obey every item strictly and verify before/after without touching unasked parts!
  if (options.focus?.trim()) {
    const parsed = parseEnhanceChecklist(options.focus);
    const hasSpecificOp = parsed.requirements.some(
      (r) =>
        r.kind === "set_color" ||
        r.kind === "scale_axis" ||
        r.kind === "resize_feature" ||
        r.kind === "remove_feature" ||
        r.kind === "wheel_size" ||
        r.kind === "ride_height" ||
        r.kind === "impossible"
    );
    if (hasSpecificOp || parsed.needsClarification) {
      const checked = executeEnhanceChecklist(spec, options.focus);
      const diff = diffDesignSpecs(spec, checked.spec);
      return {
        ok: true,
        spec: checked.spec,
        diff: { ...diff, summaryLines: [checked.summary, ...diff.summaryLines] },
        changed: checked.changed,
        noFurtherImprovements: !checked.changed && !checked.needsClarification,
        summary: checked.summary,
        additions: [],
      };
    }
  }

  const brief = buildBriefFromIdea(spec.title || spec.summary || "project");
  const family =
    spec.family && spec.family !== "freeform"
      ? spec.family
      : brief.family !== "freeform"
        ? brief.family
        : "freeform";
  const variant = spec.variant;
  const anchor = getAssemblyMetrics(spec, true); // Ignore existing extras so nothing stacks on extras!
  const beforeFp = computeSpecFingerprint(spec, 0);
  const beforeShapes = spec.shapes?.length ?? 0;

  const allowed = getAllowedExtrasForFamily(family, variant).filter(
    (d) => isExtraAllowedForFamily(d.kind, family, variant) && !hasExtraKind(spec, d.kind)
  );

  // Rank allowed extras by relevance to user's optional focus query + Brief keywords
  const focusText = `${options.focus ?? ""} ${brief.must_have_features.join(" ")} ${brief.style_keywords.join(" ")}`.toLowerCase();
  const focusTokens = focusText.split(/[^a-z0-9]+/).filter((w) => w.length >= 3);

  const scored = allowed
    .map((desc, idx) => {
      let score = 0;
      for (const kw of desc.keywords) {
        if (focusTokens.some((tok) => kw.includes(tok) || tok.includes(kw))) score += 3;
      }
      return { desc, score, idx };
    })
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : a.idx - b.idx));

  const maxPerClick = Math.min(6, Math.max(1, options.maxAdditions ?? 2));
  const picked = scored.slice(0, maxPerClick).map((x) => x.desc);

  // Check if Critic also finds any safe family-allowed missing required extras
  const criticPre = runDeterministicCritic(spec, brief, { maxLoops: 1 });
  const nextShapes: FreeformShape[] = [...(criticPre.patchedSpec.shapes ?? [])];
  const summaryParts: string[] = [...criticPre.patchesApplied];
  const additions: EnhanceAddition[] = [];

  for (const item of picked) {
    // Hard guard: never mount an extra unless family matches and parent group exists (or generic anchor)
    if (!isExtraAllowedForFamily(item.kind, family, variant)) continue;
    const mountTarget = item.mountsOn[0] ?? "body";
    const added = buildExtraShapes(item.kind, {
      idPrefix: `enh_${item.kind}`,
      lengthMm: anchor.lengthMm,
      widthMm: anchor.widthMm,
      topY: anchor.hullTopY,
      colorToken: anchor.colorToken,
      anchor,
    });
    nextShapes.push(...added);
    const reason =
      focusTokens.length > 0 && item.keywords.some((kw) => focusTokens.includes(kw))
        ? `Matches "${options.focus?.trim().slice(0, 40)}": ${item.defaultReason}`
        : item.defaultReason;
    additions.push({
      kind: item.kind,
      label: item.label,
      reason,
      mountsOn: mountTarget,
    });
    summaryParts.push(item.label.toLowerCase());
  }

  // Validate & fix bounds/grounding
  const fixed = validateAndFixShapes(nextShapes, { family });
  const addedShapeCount = Math.max(0, fixed.shapes.length - beforeShapes);

  const nextSpec: DesignSpec = {
    ...criticPre.patchedSpec,
    family,
    shapes: fixed.shapes,
    assumptions: Array.from(
      new Set([
        ...criticPre.patchedSpec.assumptions,
        ...(additions.length > 0
          ? [`Added ${additions.map((a) => `${a.label} (${a.reason})`).join("; ")}`]
          : []),
      ])
    ).slice(0, 20),
  };

  const afterFp = computeSpecFingerprint(nextSpec, 0);
  const changed = afterFp !== beforeFp || addedShapeCount > 0;
  const diff = diffDesignSpecs(spec, nextSpec);

  if (!changed) {
    return {
      ok: true,
      spec,
      diff,
      changed: false,
      noFurtherImprovements: true,
      summary: "No further improvements found — all family-appropriate extras are already present.",
      additions: [],
    };
  }

  const summary =
    additions.length > 0
      ? `Added: ${additions.map((a) => a.label).join(", ")}`
      : summaryParts.length > 0
        ? `Added: ${summaryParts.join(", ")}`
        : `Added ${addedShapeCount} detail shape${addedShapeCount === 1 ? "" : "s"}.`;

  return {
    ok: true,
    spec: nextSpec,
    diff: {
      ...diff,
      summaryLines: [summary, ...diff.summaryLines],
    },
    changed: true,
    noFurtherImprovements: false,
    summary,
    additions,
  };
}

function makeUniquePartId(spec: DesignSpec, prefix: string): string {
  const ids = new Set(spec.parts.map((p) => p.id));
  let i = spec.parts.length + 1;
  while (ids.has(`${prefix}${i}`)) i++;
  return `${prefix}${i}`;
}

/**
 * Deterministic natural-language spec revision engine.
 * Handles common engineering edits reliably even when Gemini API is offline or unconfigured,
 * and honestly declines impossible/unrecognised edits instead of pretending they succeeded.
 */
export function reviseDesignSpecDeterministically(
  spec: DesignSpec,
  rawMessage: string
): SpecEditResult {
  const msg = rawMessage.trim();
  const lower = msg.toLowerCase();
  const family = spec.family ?? "car";
  const metrics = getAssemblyMetrics(spec);

  const next: DesignSpec = {
    ...spec,
    parts: spec.parts.map((p) => ({
      ...p,
      size: [...p.size] as [number, number, number],
      position: [...p.position] as [number, number, number],
      rotation: [...p.rotation] as [number, number, number],
    })),
    connections: spec.connections.map((c) => ({ ...c })),
    animations: spec.animations.map((a) => ({ ...a, targets: [...a.targets] })),
    shapes: spec.shapes ? spec.shapes.map((s) => ({
      ...s,
      size: [...s.size] as [number, number, number],
      position: [...s.position] as [number, number, number],
      rotation: [...s.rotation] as [number, number, number],
    })) : [],
    assumptions: [...spec.assumptions],
  };

  const changes: string[] = [];

  // 1. Wing length / size edits ("make the wings longer", "bigger wings", "wider wings")
  if (/\bwing(s)?\b/.test(lower) && /\b(long|longer|big|bigger|wide|wider|extend|stretch|short|shorter|small|smaller)\b/.test(lower)) {
    const shrink = /\b(short|shorter|small|smaller)\b/.test(lower);
    const factor = shrink ? 0.78 : 1.3;
    let touched = 0;
    next.shapes = (next.shapes ?? []).map((s) => {
      if (/\b(wing|spoiler|fin|aileron)\b/i.test(`${s.label} ${s.id} ${s.group}`)) {
        touched++;
        return {
          ...s,
          size: [
            Number(Math.min(1400, Math.max(4, s.size[0] * (shrink ? 0.88 : 1.08))).toFixed(1)),
            s.size[1],
            Number(Math.min(1400, Math.max(4, s.size[2] * factor)).toFixed(1)),
          ],
        };
      }
      return s;
    });
    next.parts = next.parts.map((p) => {
      if (/\b(wing|spoiler|fin)\b/i.test(`${p.label} ${p.libraryKey}`)) {
        touched++;
        return {
          ...p,
          size: [
            p.size[0],
            p.size[1],
            Number(Math.min(1400, Math.max(4, p.size[2] * factor)).toFixed(1)),
          ],
        };
      }
      return p;
    });
    if (touched === 0) {
      // No wings existed yet — add a pair of wing/spoiler blades to satisfy the request
      const added = buildExtraShapes("spoiler", {
        idPrefix: `chat_wing_${Date.now().toString(36).slice(-3)}`,
        lengthMm: metrics.lengthMm,
        widthMm: Math.round(metrics.widthMm * (shrink ? 0.9 : 1.3)),
        topY: metrics.topY,
      });
      next.shapes = [...(next.shapes ?? []), ...added];
      changes.push(`Added ${shrink ? "compact" : "extended"} wing assembly (${Math.round(metrics.widthMm * (shrink ? 0.9 : 1.3))} mm span)`);
    } else {
      changes.push(`${shrink ? "Shortened" : "Lengthened"} ${touched} wing shape(s)/part(s) by ${shrink ? "−22%" : "+30%"}`);
    }
  }

  // 2. Color edits ("make it red", "paint it blue", "change color to black", etc.)
  const colorMatch = lower.match(/\b(red|crimson|blue|cobalt|black|stealth|dark|silver|grey|gray|slate|white|pearl|green|olive|yellow|amber|orange|teal|copper|carbon)\b/);
  if (colorMatch && /\b(make|paint|color|colour|turn|set|change|red|blue|black|silver|white|green|yellow|orange|teal|grey|gray|crimson|cobalt|carbon)\b/.test(lower)) {
    const col = COLOR_MAP[colorMatch[1]!];
    if (col) {
      if (!next.shapes || next.shapes.length === 0) {
        // Ensure body shell exists so the color change is visibly reflected in 2D/3D and spec!
        next.shapes = [
          {
            id: `chat_body_tint`,
            kind: "box",
            label: `Main Body Shell (${col.label})`,
            group: "body",
            materialRole: "body",
            colorToken: col.token,
            position: [0, Math.max(18, Math.round(metrics.topY * 0.45)), 0],
            rotation: [0, 0, 0],
            size: [Math.round(metrics.lengthMm * 0.85), Math.max(12, Math.round(metrics.topY * 0.35)), Math.round(metrics.widthMm * 0.8)],
          },
        ];
        changes.push(`Added ${col.label} body shell finishing token ("${col.token}")`);
      } else {
        let updated = 0;
        next.shapes = next.shapes.map((s) => {
          if (s.materialRole === "body" || s.materialRole === "accent" || s.group === "body" || s.group === "aero") {
            updated++;
            return { ...s, colorToken: col.token };
          }
          return s;
        });
        if (updated === 0) {
          next.shapes[0] = { ...next.shapes[0]!, colorToken: col.token };
          updated = 1;
        }
        changes.push(`Changed color of ${updated} body/aero shape(s) to ${col.label} ("${col.token}")`);
      }
      next.assumptions.push(`Finish color set to ${col.label}.`);
    }
  }

  // 3. Remove part/shape ("remove the camera", "delete spoiler", "without sensor")
  const removeMatch = lower.match(/\b(?:remove|delete|drop|take off|without)\s+(?:the\s+|a\s+|an\s+)?([a-z0-9_\-\s]{2,28})/i);
  if (removeMatch) {
    const target = removeMatch[1]!.replace(/\b(please|from.*|part|module)\b/g, "").trim();
    const targetWord = target.split(/\s+/)[0] || target;
    if (targetWord.length >= 2) {
      const removedPartIds = new Set<string>();
      const keptParts = next.parts.filter((p) => {
        const hit = `${p.label} ${p.libraryKey} ${p.role}`.toLowerCase().includes(targetWord);
        if (hit) removedPartIds.add(p.id);
        return !hit;
      });
      const beforeShapes = next.shapes?.length ?? 0;
      const keptShapes = (next.shapes ?? []).filter(
        (s) => !`${s.label} ${s.group} ${s.id}`.toLowerCase().includes(targetWord)
      );
      const removedShapeCount = beforeShapes - keptShapes.length;

      if (removedPartIds.size > 0 || removedShapeCount > 0) {
        if (keptParts.length === 0) {
          return {
            ok: false,
            spec,
            diff: diffDesignSpecs(spec, spec),
            changed: false,
            summary: `I couldn't remove "${target}" because it would leave the design with zero parts.`,
            cannotDoReason: "Cannot remove all parts from a concept.",
          };
        }
        next.parts = keptParts;
        next.shapes = keptShapes;
        next.connections = next.connections.filter(
          (c) => !removedPartIds.has(c.from) && !removedPartIds.has(c.to)
        );
        next.animations = next.animations
          .map((a) => ({ ...a, targets: a.targets.filter((id) => !removedPartIds.has(id)) }))
          .filter((a) => a.targets.length > 0);
        changes.push(`Removed ${removedPartIds.size} part(s) and ${removedShapeCount} shape(s) matching "${target}"`);
      } else if (changes.length === 0) {
        return {
          ok: false,
          spec,
          diff: diffDesignSpecs(spec, spec),
          changed: false,
          summary: `No "${target}" was found in the current design to remove.`,
          cannotDoReason: `Target "${target}" not present.`,
        };
      }
    }
  }

  // 4. Add extras or hardware parts ("add a spoiler", "add vents", "add camera", "add servo", "add ultrasonic")
  if (/\b(add|include|attach|put|mount|give it)\b/.test(lower)) {
    const extraChecks: Array<[RegExp, ExtraKind, string]> = [
      [/\b(spoiler|rear wing|wing)\b/, "spoiler", "rear spoiler wing & pylons"],
      [/\b(fin|fins|tail fin)\b/, "fin", "vertical tail fins"],
      [/\b(scoop|intake)\b/, "scoop", "roof air scoop"],
      [/\b(vent|vents|cooling)\b/, "vent", "2 side cooling vents"],
      [/\b(light|lights|led|headlight|light bar)\b/, "light_bar", "LED light bar"],
      [/\b(skirt|skirts)\b/, "skirt", "side aero skirts"],
      [/\b(bumper)\b/, "bumper", "front bumper bar"],
      [/\b(antenna|telemetry)\b/, "antenna", "telemetry antenna"],
      [/\b(canopy|cockpit)\b/, "canopy", "cockpit canopy"],
      [/\b(guard|prop guard|ring)\b/, "guard", "protective guard ring"],
    ];
    for (const [re, kind, lbl] of extraChecks) {
      if (re.test(lower)) {
        const added = buildExtraShapes(kind, {
          idPrefix: `chat_${kind}_${Date.now().toString(36).slice(-3)}`,
          lengthMm: metrics.lengthMm,
          widthMm: metrics.widthMm,
          topY: metrics.topY,
        });
        next.shapes = [...(next.shapes ?? []), ...added];
        changes.push(`Added ${lbl}`);
        break;
      }
    }

    if (changes.length === 0) {
      const partChecks: Array<[RegExp, { libraryKey: string; label: string; role: DesignSpec["parts"][number]["role"]; size: [number, number, number]; generic?: boolean }]> = [
        [/\b(camera|fpv|cam)\b/, { libraryKey: "camera_fpv", label: "FPV / Vision Camera", role: "sensor", size: [22, 22, 19], generic: true }],
        [/\b(servo|sg90)\b/, { libraryKey: "servo_sg90", label: "SG90 Micro Servo", role: "actuator", size: [23, 29, 12] }],
        [/\b(ultrasonic|hc-?sr04|sonar)\b/, { libraryKey: "sensor_ultrasonic", label: "HC-SR04 Ultrasonic Sensor", role: "sensor", size: [45, 20, 15] }],
        [/\b(lidar|tof)\b/, { libraryKey: "box", label: "LiDAR / ToF Range Sensor", role: "sensor", size: [35, 25, 35], generic: true }],
        [/\b(gps)\b/, { libraryKey: "box", label: "GPS Module", role: "sensor", size: [28, 8, 28], generic: true }],
        [/\b(buzzer|speaker)\b/, { libraryKey: "cylinder", label: "Piezo Buzzer", role: "actuator", size: [12, 10, 12], generic: true }],
      ];
      for (const [re, def] of partChecks) {
        if (re.test(lower)) {
          const newId = makeUniquePartId(next, "p");
          next.parts.push({
            id: newId,
            libraryKey: def.libraryKey,
            sku: null,
            label: def.label,
            role: def.role,
            generic: def.generic,
            size: def.size,
            position: [Math.round(metrics.lengthMm * 0.25), Math.round(metrics.topY * 0.72), 0],
            rotation: [0, 0, 0],
            notes: "Added via chat revision",
          });
          if (next.parts[0]) {
            next.connections.push({
              from: newId,
              to: next.parts[0].id,
              type: "wire",
              note: "Mount & wire",
            });
          }
          changes.push(`Added ${def.label}`);
          break;
        }
      }
    }
  }

  // 5. Overall dimension scaling ("make it wider", "longer", "taller", "bigger", "smaller", "narrower")
  if (/\b(wider|wide|narrower|longer|long|shorter|taller|tall|higher|bigger|larger|smaller|compact)\b/.test(lower) && !/\bwing(s)?\b/.test(lower)) {
    let sx = 1;
    let sy = 1;
    let sz = 1;
    const desc: string[] = [];
    if (/\bwider|wide\b/.test(lower)) { sz = 1.25; desc.push("wider (+25% Z)"); }
    else if (/\bnarrower\b/.test(lower)) { sz = 0.8; desc.push("narrower (−20% Z)"); }
    if (/\blonger|long\b/.test(lower)) { sx = 1.25; desc.push("longer (+25% X)"); }
    else if (/\bshorter\b/.test(lower)) { sx = 0.8; desc.push("shorter (−20% X)"); }
    if (/\btaller|tall|higher\b/.test(lower)) { sy = 1.25; desc.push("taller (+25% Y)"); }
    if (/\bbigger|larger\b/.test(lower) && desc.length === 0) { sx = 1.2; sy = 1.2; sz = 1.2; desc.push("larger (+20% overall)"); }
    if (/\bsmaller|compact\b/.test(lower) && desc.length === 0) { sx = 0.82; sy = 0.82; sz = 0.82; desc.push("smaller (−18% overall)"); }

    if (desc.length > 0) {
      next.parts = next.parts.map((p) => ({
        ...p,
        size: [
          Number(Math.min(1800, Math.max(2, p.size[0] * sx)).toFixed(1)),
          Number(Math.min(1800, Math.max(2, p.size[1] * sy)).toFixed(1)),
          Number(Math.min(1800, Math.max(2, p.size[2] * sz)).toFixed(1)),
        ],
        position: [
          Number((p.position[0] * sx).toFixed(1)),
          Number((p.position[1] * sy).toFixed(1)),
          Number((p.position[2] * sz).toFixed(1)),
        ],
      }));
      next.shapes = (next.shapes ?? []).map((s) => ({
        ...s,
        size: [
          Number(Math.min(1800, Math.max(2, s.size[0] * sx)).toFixed(1)),
          Number(Math.min(1800, Math.max(2, s.size[1] * sy)).toFixed(1)),
          Number(Math.min(1800, Math.max(2, s.size[2] * sz)).toFixed(1)),
        ],
        position: [
          Number((s.position[0] * sx).toFixed(1)),
          Number((s.position[1] * sy).toFixed(1)),
          Number((s.position[2] * sz).toFixed(1)),
        ],
      }));
      changes.push(`Scaled model ${desc.join(", ")}`);
    }
  }

  if (changes.length === 0) {
    return {
      ok: false,
      spec,
      diff: diffDesignSpecs(spec, spec),
      changed: false,
      summary: `I couldn't apply "${msg}" automatically right now. Try specific edits like "make it wider", "make the wings longer", "add a spoiler", "make it red", or "remove the camera".`,
      cannotDoReason: "Unsupported edit instruction without AI planner key.",
    };
  }

  const fixed = validateAndFixShapes(next.shapes ?? [], { family });
  next.shapes = fixed.shapes;
  const diff = diffDesignSpecs(spec, next);

  return {
    ok: true,
    spec: next,
    diff: {
      ...diff,
      summaryLines: [...changes, ...diff.summaryLines],
    },
    changed: true,
    summary: changes.join("; "),
  };
}
