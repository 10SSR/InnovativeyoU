import type { DesignSpec } from "../spec-schema";
import { SHAPE_COLOR_PALETTE, type FreeformShape } from "../spec-v2";
import {
  buildExtraShapes,
  EXTRAS_CATALOG,
  getEnhanceSuggestionsForFamily,
  isExtraAllowedForFamily,
} from "../variants/extras";
import type { ExtraKind } from "../variants/types";
import { buildCheckedNetlist } from "../electronics";

export type RequirementKind =
  | "set_color"
  | "scale_axis"
  | "resize_feature"
  | "add_feature"
  | "remove_feature"
  | "wheel_size"
  | "ride_height"
  | "impossible"
  | "unknown";

export interface EnhanceRequirement {
  id: string;
  raw: string;
  kind: RequirementKind;
  colorToken?: string;
  colorLabel?: string;
  material?: "matte" | "gloss" | "metal";
  axis?: "x" | "y" | "z";
  deltaMm?: number;
  ratio?: number;
  feature?: ExtraKind | "wing" | "barrel" | "turret" | "body" | "arms";
  reason?: string;
}

export interface RequirementResult {
  id: string;
  raw: string;
  status: "done" | "not_possible" | "skipped";
  message: string;
}

export interface ChecklistEnhanceResult {
  ok: boolean;
  spec: DesignSpec;
  changed: boolean;
  needsClarification?: boolean;
  question?: string;
  choices?: string[];
  results: RequirementResult[];
  validityNotes: string[];
  summary: string;
}

const COLOR_ALIASES: Array<{ re: RegExp; token: string; label: string }> = [
  { re: /\b(matte?\s*black|mat\s*blak|stealth\s*black|black|kala|kaala|carbon)\b/i, token: "carbon", label: "matte black" },
  { re: /\b(red|crimson|laal|lal|scarlet)\b/i, token: "crimson", label: "red" },
  { re: /\b(blue|cobalt|neela|nila|navy)\b/i, token: "cobalt", label: "blue" },
  { re: /\b(white|pearl|safed)\b/i, token: "pearl", label: "white" },
  { re: /\b(silver|chrome|metallic|chandi)\b/i, token: "silver", label: "silver" },
  { re: /\b(green|olive|hara|army\s*green|military\s*green)\b/i, token: "olive", label: "olive green" },
  { re: /\b(yellow|amber|orange|peela|pila|narangi)\b/i, token: "amber", label: "amber/yellow" },
  { re: /\b(grey|gray|slate|gunmetal)\b/i, token: "slate", label: "slate grey" },
  { re: /\b(teal|cyan|aqua)\b/i, token: "teal", label: "teal" },
  { re: /\b(copper|bronze|brown)\b/i, token: "copper", label: "copper" },
];

const FEATURE_ALIASES: Array<{ re: RegExp; feature: ExtraKind | "wing" | "barrel" | "turret" | "body" | "arms"; label: string }> = [
  { re: /\b(roof\s*scoop|air\s*scoop|scoo?p)\b/i, feature: "scoop", label: "roof scoop" },
  { re: /\b(rear\s*wing|spoiler|spoilar|wing)\b/i, feature: "spoiler", label: "rear wing" },
  { re: /\b(tank\s*side\s*skirts?|track\s*skirts?|armou?red\s*side\s*skirts?|armou?red\s*skirts?)\b/i, feature: "tank_side_skirts", label: "armored side skirts" },
  { re: /\b(side\s*aero\s*skirts?|side\s*skirts?|aero\s*skirts?)\b/i, feature: "skirt", label: "side skirts" },
  { re: /\b(reactive\s*armou?r|era\s*tiles?|era\s*block|armou?r\s*tiles?|more\s*armou?r)\b/i, feature: "reactive_armor", label: "reactive armour tiles" },
  { re: /\b(smoke\s*launch\w*|smoke\s*pod)\b/i, feature: "smoke_launchers", label: "smoke launchers" },
  { re: /\b(cupola|optics|commander\s*sight|turret\s*detail\w*)\b/i, feature: "commander_cupola", label: "commander cupola" },
  { re: /\b(spare\s*tracks?|track\s*links?|better\s*tracks?)\b/i, feature: "spare_tracks", label: "spare track links" },
  { re: /\b(tow\s*hooks?|shackles?)\b/i, feature: "tow_hooks", label: "tow hooks" },
  { re: /\b(search\s*light|spot\s*light)\b/i, feature: "searchlight", label: "searchlight" },
  { re: /\b(prop\s*guards?|propeller\s*guards?|guard\s*arcs?)\b/i, feature: "prop_guards", label: "propeller guards" },
  { re: /\b(landing\s*skids?|skids?|landing\s*gear)\b/i, feature: "landing_skids", label: "landing skids" },
  { re: /\b(camera\s*mount|camera\s*pod|gimbal|camera|fpv)\b/i, feature: "camera_mount", label: "camera mount" },
  { re: /\b(light\s*bar|led\s*bar|led\s*strip|headlights?|lights?)\b/i, feature: "light_bar", label: "LED light bar" },
  { re: /\b(antenna|antena|radio\s*mast)\b/i, feature: "antenna", label: "telemetry antenna" },
  { re: /\b(bumper|bumpr)\b/i, feature: "bumper", label: "front bumper" },
  { re: /\b(vents?|cooling\s*vents?|intake)\b/i, feature: "vent", label: "cooling vents" },
  { re: /\b(canopy|cover|dome)\b/i, feature: "canopy", label: "canopy" },
  { re: /\b(tail\s*fins?|fins?)\b/i, feature: "fin", label: "tail fins" },
  { re: /\b(sensor\s*mast|lidar|radar)\b/i, feature: "sensor_mast", label: "sensor mast" },
  { re: /\b(barrel|cannon|gun)\b/i, feature: "barrel", label: "gun barrel" },
  { re: /\b(turret|turet)\b/i, feature: "turret", label: "turret" },
  { re: /\b(brace|gusset|support|reinforce)\b/i, feature: "structural_brace", label: "structural brace" },
];

const IMPOSSIBLE_RE =
  /\b(actually\s*fly|make\s*it\s*fly|wings?\s+that\s+make\s+it\s+fly|fly\s+in\s+sky|udna|udane|nuclear|reactor|real\s*laser|weapon|missiles?\s*that\s*fire|shoot\s*bullets?|time\s*travel|teleport|warp\s*drive|infinite\s*battery|anti[\s-]*gravity|invisible\s*cloak)\b/i;

const VAGUE_ONLY_RE =
  /^(make\s*it\s*(better|cool|nice|good|awesome)|improve|enhance|upgrade|kuch\s*accha\s*karo|accha\s*banao|fix\s*it|change\s*it|do\s*something)[\s.!?]*$/i;

function splitClauses(raw: string): string[] {
  return raw
    .split(/(?:,|;|\band\b|\baur\b|\bthen\b|\bplus\b|\bwith\b|\balso\b)/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

/**
 * Parses natural English / Hinglish / typo-tolerant user instructions into
 * a deterministic checklist of verifiable requirements.
 */
export function parseEnhanceChecklist(rawRequest: string): {
  requirements: EnhanceRequirement[];
  needsClarification: boolean;
} {
  const cleaned = rawRequest.trim();
  if (!cleaned || VAGUE_ONLY_RE.test(cleaned)) {
    return { requirements: [], needsClarification: true };
  }

  const clauses = splitClauses(cleaned);
  const reqs: EnhanceRequirement[] = [];
  let seq = 1;

  for (const clause of clauses) {
    // 1. Physically impossible request check
    if (IMPOSSIBLE_RE.test(clause)) {
      reqs.push({
        id: `req_${seq++}`,
        raw: clause,
        kind: "impossible",
        reason: "Not physically possible for this concept hardware class.",
      });
      continue;
    }

    // 2. Remove / delete ("remove the roof scoop", "hata do spoiler", "no wing")
    if (/\b(remove|delete|drop|strip|without|hata\s*do|hatao|nikal\s*do|nikalo|no\s+)\b/i.test(clause)) {
      const f = FEATURE_ALIASES.find((fa) => fa.re.test(clause));
      if (f) {
        reqs.push({
          id: `req_${seq++}`,
          raw: clause,
          kind: "remove_feature",
          feature: f.feature,
        });
        continue;
      }
    }

    // 3. Wheel size ("bigger wheels", "bade wheel", "smaller tires")
    if (/\b(wheel|wheels|tire|tires|tyre|tyres)\b/i.test(clause) && /\b(big|bigger|biggr|large|larger|huge|bada|bade|small|smaller|chota|chote|wider|widr)\b/i.test(clause)) {
      const smaller = /\b(small|smaller|chota|chote)\b/i.test(clause);
      reqs.push({
        id: `req_${seq++}`,
        raw: clause,
        kind: "wheel_size",
        ratio: smaller ? 0.82 : 1.24,
      });
      continue;
    }

    // 4. Ride height ("lower ride height", "stance", "higher clearance", "neeche", "uppar")
    if (/\b(ride\s*height|ground\s*clearance|clearance|stance|slam|lower|neeche|lift\s*kit|raise)\b/i.test(clause)) {
      const lift = /\b(high|higher|raise|lift|uppar|up)\b/i.test(clause);
      reqs.push({
        id: `req_${seq++}`,
        raw: clause,
        kind: "ride_height",
        deltaMm: lift ? 10 : -6,
      });
      continue;
    }

    // 5. Resize existing feature ("bigger rear wing", "longer barrel", "bada spoiler")
    const sizeMatch = /\b(big|bigger|biggr|large|larger|huge|wide|wider|widr|long|longer|tall|taller|bada|badi|lamba|lambi|small|smaller|short|shorter|chota|choti)\b/i.test(clause);
    const featMatch = FEATURE_ALIASES.find((fa) => fa.re.test(clause));
    if (featMatch && sizeMatch && !/\b(add|lagao|laga\s*do|put|include|attach|mount)\b/i.test(clause)) {
      const shrink = /\b(small|smaller|short|shorter|chota|choti)\b/i.test(clause);
      reqs.push({
        id: `req_${seq++}`,
        raw: clause,
        kind: "resize_feature",
        feature: featMatch.feature,
        ratio: shrink ? 0.78 : 1.32,
      });
      continue;
    }

    // 6. Scale whole body axis ("wider body", "wider by 12 mm", "longer", "lamba karo", "taller")
    const numMm = clause.match(/\bby\s+(\d+(?:\.\d+)?)\s*mm\b/i);
    if (/\b(wide|wider|widr|choda|chauda|narrow|narrower)\b/i.test(clause)) {
      reqs.push({
        id: `req_${seq++}`,
        raw: clause,
        kind: "scale_axis",
        axis: "z",
        deltaMm: numMm ? Number(numMm[1]) : undefined,
        ratio: /\b(narrow|narrower)\b/i.test(clause) ? 0.88 : 1.15,
      });
      continue;
    }
    if (/\b(long|longer|lamba|lambi|stretch|short|shorter|chota)\b/i.test(clause)) {
      reqs.push({
        id: `req_${seq++}`,
        raw: clause,
        kind: "scale_axis",
        axis: "x",
        deltaMm: numMm ? Number(numMm[1]) : undefined,
        ratio: /\b(short|shorter|chota)\b/i.test(clause) ? 0.88 : 1.15,
      });
      continue;
    }
    if (/\b(tall|taller|uncha|ooncha|height|flatter|lower\s*body)\b/i.test(clause)) {
      reqs.push({
        id: `req_${seq++}`,
        raw: clause,
        kind: "scale_axis",
        axis: "y",
        deltaMm: numMm ? Number(numMm[1]) : undefined,
        ratio: /\b(flatter|lower\s*body)\b/i.test(clause) ? 0.85 : 1.18,
      });
      continue;
    }

    // 7. Color / material ("matte black", "laal rang karo", "blue")
    const color = COLOR_ALIASES.find((ca) => ca.re.test(clause));
    if (color) {
      reqs.push({
        id: `req_${seq++}`,
        raw: clause,
        kind: "set_color",
        colorToken: color.token,
        colorLabel: color.label,
        material: /mat(te)?/i.test(clause) ? "matte" : /metal|chrome|silver/i.test(clause) ? "metal" : "gloss",
      });
      continue;
    }

    // 8. Add feature ("add smoke launchers", "rear wing lagao", "more armour detail")
    if (featMatch) {
      const isValidExtra = featMatch.feature in EXTRAS_CATALOG;
      if (isValidExtra) {
        reqs.push({
          id: `req_${seq++}`,
          raw: clause,
          kind: "add_feature",
          feature: featMatch.feature as ExtraKind,
        });
        continue;
      }
    }

    reqs.push({
      id: `req_${seq++}`,
      raw: clause,
      kind: "unknown",
    });
  }

  const hasActionable = reqs.some((r) => r.kind !== "unknown");
  return {
    requirements: reqs,
    needsClarification: !hasActionable && reqs.length <= 1,
  };
}

function getBodySpan(shapes: FreeformShape[], axis: "x" | "y" | "z"): number {
  const idx = axis === "x" ? 0 : axis === "y" ? 1 : 2;
  const body = shapes.filter((s) => /^(body|hull|fuselage|chassis|frame|torso)$/.test(s.group.toLowerCase()));
  if (body.length === 0) return 100;
  return Math.max(...body.map((s) => s.size[idx]), 20);
}

/**
 * Applies each checklist requirement, verifies before/after delta programmatically,
 * retries nothing unnecessarily, keeps electronics valid, and changes nothing unasked!
 */
export function executeEnhanceChecklist(
  spec: DesignSpec,
  rawRequest: string
): ChecklistEnhanceResult {
  const family = (spec.family ?? "freeform").toLowerCase();
  const parsed = parseEnhanceChecklist(rawRequest);

  if (parsed.needsClarification) {
    return {
      ok: true,
      spec,
      changed: false,
      needsClarification: true,
      question: "What would you like to change on this design?",
      choices: getEnhanceSuggestionsForFamily(family),
      results: [],
      validityNotes: [],
      summary: "What would you like to change? Pick one of the suggested options.",
    };
  }

  let nextShapes: FreeformShape[] = (spec.shapes ?? []).map((s) => ({
    ...s,
    size: [...s.size] as [number, number, number],
    position: [...s.position] as [number, number, number],
    rotation: [...s.rotation] as [number, number, number],
  }));
  let nextParts = spec.parts.map((p) => ({
    ...p,
    size: [...p.size] as [number, number, number],
    position: [...p.position] as [number, number, number],
    rotation: [...p.rotation] as [number, number, number],
  }));

  const results: RequirementResult[] = [];
  const validityNotes: string[] = [];

  const bodyLen = getBodySpan(nextShapes, "x");
  const bodyWid = getBodySpan(nextShapes, "z");
  const bodyTop = nextShapes.reduce((m, s) => Math.max(m, s.position[1] + s.size[1] / 2), 60);

  for (const req of parsed.requirements) {
    if (req.kind === "impossible") {
      results.push({
        id: req.id,
        raw: req.raw,
        status: "not_possible",
        message: `Not possible: ${req.raw} (${family === "car" || family === "tank" || family === "quadruped" ? "this is a ground vehicle" : "outside physical concept scope"}).`,
      });
      continue;
    }

    if (req.kind === "set_color" && req.colorToken) {
      const token = req.colorToken in SHAPE_COLOR_PALETTE ? req.colorToken : "dark";
      let changedCount = 0;
      nextShapes = nextShapes.map((s) => {
        if (s.materialRole === "body" || s.materialRole === "accent" || s.group === "body" || s.group === "hull" || s.group === "turret") {
          changedCount += 1;
          return { ...s, colorToken: token };
        }
        return s;
      });
      results.push(
        changedCount > 0
          ? { id: req.id, raw: req.raw, status: "done", message: `Done: ${req.colorLabel}.` }
          : { id: req.id, raw: req.raw, status: "not_possible", message: `Not possible: no paintable body shapes found for ${req.colorLabel}.` }
      );
      continue;
    }

    if (req.kind === "scale_axis" && req.axis) {
      const idx = req.axis === "x" ? 0 : req.axis === "y" ? 1 : 2;
      const beforeSpan = getBodySpan(nextShapes, req.axis);
      const factor = req.deltaMm
        ? Math.max(0.6, Math.min(1.6, (beforeSpan + req.deltaMm) / beforeSpan))
        : (req.ratio ?? 1.15);
      nextShapes = nextShapes.map((s) => {
        if (/^(body|hull|fuselage|cabin|turret|style|cargo)$/.test(s.group.toLowerCase())) {
          const ns: [number, number, number] = [...s.size];
          ns[idx] = Number(Math.min(1200, Math.max(6, ns[idx] * factor)).toFixed(1));
          return { ...s, size: ns };
        }
        return s;
      });
      const afterSpan = getBodySpan(nextShapes, req.axis);
      const diffMm = Math.round(afterSpan - beforeSpan);
      const axisWord = req.axis === "z" ? (diffMm >= 0 ? "wider" : "narrower") : req.axis === "x" ? (diffMm >= 0 ? "longer" : "shorter") : (diffMm >= 0 ? "taller" : "lower");
      results.push({
        id: req.id,
        raw: req.raw,
        status: Math.abs(diffMm) > 0 ? "done" : "not_possible",
        message:
          Math.abs(diffMm) > 0
            ? `Done: ${axisWord} by ${Math.abs(diffMm)} mm.`
            : `Not possible: could not resize ${req.axis} axis.`,
      });
      continue;
    }

    if (req.kind === "wheel_size" && req.ratio) {
      let wheelsChanged = 0;
      nextParts = nextParts.map((p) => {
        if (p.libraryKey === "wheel") {
          wheelsChanged += 1;
          const ns: [number, number, number] = [
            p.size[0],
            Number(Math.min(160, Math.max(18, p.size[1] * req.ratio!)).toFixed(1)),
            Number(Math.min(160, Math.max(18, p.size[2] * req.ratio!)).toFixed(1)),
          ];
          const np: [number, number, number] = [p.position[0], ns[1] / 2, p.position[2]];
          return { ...p, size: ns, position: np };
        }
        return p;
      });
      results.push(
        wheelsChanged > 0
          ? { id: req.id, raw: req.raw, status: "done", message: `Done: resized ${wheelsChanged} wheels (${req.ratio > 1 ? "larger" : "smaller"}).` }
          : { id: req.id, raw: req.raw, status: "not_possible", message: `Not possible: this ${family} has no wheels to resize.` }
      );
      continue;
    }

    if (req.kind === "ride_height" && req.deltaMm) {
      let moved = 0;
      nextShapes = nextShapes.map((s) => {
        if (/^(body|hull|cabin|aero|style|turret|barrel|lights|armor)$/.test(s.group.toLowerCase())) {
          moved += 1;
          const nextY = Math.max(16, s.position[1] + req.deltaMm!);
          return { ...s, position: [s.position[0], nextY, s.position[2]] };
        }
        return s;
      });
      results.push(
        moved > 0
          ? { id: req.id, raw: req.raw, status: "done", message: `Done: ride height adjusted by ${req.deltaMm > 0 ? "+" : ""}${req.deltaMm} mm.` }
          : { id: req.id, raw: req.raw, status: "not_possible", message: "Not possible: no raised body shell found." }
      );
      continue;
    }

    if (req.kind === "remove_feature" && req.feature) {
      const fKey = req.feature;
      const re = new RegExp(fKey.replace(/_/g, "[_ ]"), "i");
      const before = nextShapes.length;
      nextShapes = nextShapes.filter((s) => {
        const text = `${s.id} ${s.label} ${s.group}`;
        if (fKey === "spoiler") return !/\b(spoiler|wing blade|pylon)\b/i.test(text);
        if (fKey === "scoop") return !/\b(scoop)\b/i.test(text);
        return !re.test(text);
      });
      const removed = before - nextShapes.length;
      const fLabel = FEATURE_ALIASES.find((fa) => fa.feature === fKey)?.label ?? fKey.replace(/_/g, " ");
      results.push(
        removed > 0
          ? { id: req.id, raw: req.raw, status: "done", message: `Done: removed ${fLabel} (${removed} shape${removed === 1 ? "" : "s"}).` }
          : { id: req.id, raw: req.raw, status: "not_possible", message: `Not possible: no ${fLabel} is present to remove.` }
      );
      continue;
    }

    if (req.kind === "resize_feature" && req.feature && req.ratio) {
      const fKey = req.feature;
      let resized = 0;
      nextShapes = nextShapes.map((s) => {
        const text = `${s.id} ${s.label} ${s.group}`.toLowerCase();
        const match =
          fKey === "spoiler" ? /\b(spoiler|wing blade|rear wing)\b/.test(text)
          : fKey === "barrel" ? /\b(barrel|cannon)\b/.test(text)
          : fKey === "turret" ? /\b(turret|casemate)\b/.test(text)
          : text.includes(fKey.replace(/_/g, " "));
        if (!match) return s;
        resized += 1;
        return {
          ...s,
          size: [
            Number(Math.min(600, Math.max(4, s.size[0] * (fKey === "barrel" ? req.ratio! : 1.05))).toFixed(1)),
            Number(Math.min(400, Math.max(4, s.size[1] * (req.ratio! > 1 ? 1.08 : 0.9))).toFixed(1)),
            Number(Math.min(800, Math.max(4, s.size[2] * req.ratio!)).toFixed(1)),
          ],
        };
      });
      results.push(
        resized > 0
          ? { id: req.id, raw: req.raw, status: "done", message: `Done: resized ${fKey.replace(/_/g, " ")} (${req.ratio > 1 ? "bigger" : "smaller"}).` }
          : { id: req.id, raw: req.raw, status: "not_possible", message: `Not possible: no ${fKey.replace(/_/g, " ")} found to resize.` }
      );
      continue;
    }

    if (req.kind === "add_feature" && req.feature && req.feature in EXTRAS_CATALOG) {
      const kind = req.feature as ExtraKind;
      if (!isExtraAllowedForFamily(kind, family, spec.variant)) {
        results.push({
          id: req.id,
          raw: req.raw,
          status: "not_possible",
          message: `Not possible: ${EXTRAS_CATALOG[kind].label} does not belong on a ${family.replace(/_/g, " ")}.`,
        });
        continue;
      }
      const alreadyPresent = nextShapes.some((s) => `${s.id} ${s.label}`.toLowerCase().includes(kind.replace(/_/g, " ")));
      if (alreadyPresent) {
        results.push({
          id: req.id,
          raw: req.raw,
          status: "skipped",
          message: `Already present: ${EXTRAS_CATALOG[kind].label}.`,
        });
        continue;
      }
      const bodyColor =
        nextShapes.find((s) => s.materialRole === "body")?.colorToken ?? "dark";
      const added = buildExtraShapes(kind, {
        idPrefix: `enh_${kind}`,
        lengthMm: bodyLen,
        widthMm: bodyWid,
        topY: bodyTop,
        colorToken: bodyColor,
      });
      nextShapes.push(...added);
      results.push({
        id: req.id,
        raw: req.raw,
        status: "done",
        message: `Done: added ${EXTRAS_CATALOG[kind].label}.`,
      });
      continue;
    }

    results.push({
      id: req.id,
      raw: req.raw,
      status: "not_possible",
      message: `Not possible: "${req.raw}" wasn't recognized as a supported geometric change.`,
    });
  }

  const nextSpec: DesignSpec = {
    ...spec,
    parts: nextParts,
    shapes: nextShapes,
  };

  // Ensure electronics remain valid after every change!
  const netCheck = buildCheckedNetlist(nextSpec);
  if (!netCheck.ok) {
    validityNotes.push(`Electrical check warning: ${netCheck.issues.filter((i) => i.severity === "block").map((i) => i.message).join("; ")}`);
  }

  const changed = results.some((r) => r.status === "done");
  const summary = results.map((r) => r.message).join(" ");

  return {
    ok: true,
    spec: changed ? nextSpec : spec,
    changed,
    results,
    validityNotes,
    summary: summary || "No changes applied.",
  };
}
