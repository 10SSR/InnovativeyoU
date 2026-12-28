import { z } from "zod";

export const KNOWN_FAMILIES = [
  "car",
  "drone",
  "aircraft",
  "hand",
  "robot_arm",
  "humanoid",
  "quadruped",
  "hexapod",
  "tank",
  "tank_rover",
  "boat",
  "rocket",
  "plant_watering",
  "weather_station",
  "smart_dustbin",
  "smart_lamp",
  "solar_tracker",
] as const;

export type KnownFamilyId = (typeof KNOWN_FAMILIES)[number];
export type DesignFamilyId = KnownFamilyId | "freeform";

export const designBriefSchema = z.object({
  family: z.union([z.enum(KNOWN_FAMILIES), z.literal("freeform")]),
  object_name: z.string().trim().min(1).max(100),
  style_keywords: z.array(z.string().trim().min(1).max(40)).max(16).default([]),
  must_have_features: z.array(z.string().trim().min(1).max(60)).max(16).default([]),
  count_hints: z
    .object({
      rotors: z.number().int().min(1).max(16).optional(),
      legs: z.number().int().min(1).max(12).optional(),
      wheels: z.number().int().min(1).max(12).optional(),
      fingers: z.number().int().min(1).max(10).optional(),
      wings: z.number().int().min(1).max(6).optional(),
      servos: z.number().int().min(1).max(32).optional(),
      engines: z.number().int().min(1).max(8).optional(),
    })
    .default({}),
  size_hint_mm: z.tuple([z.number().finite().min(10).max(2000), z.number().finite().min(10).max(2000), z.number().finite().min(10).max(2000)]).nullable().default(null),
  mood: z.string().trim().max(60).default("clean-technical"),
  notes: z.string().trim().max(240).default(""),
});

export type DesignBrief = z.infer<typeof designBriefSchema>;

const FAMILY_SYNONYM_RULES: Array<{ family: KnownFamilyId; pattern: RegExp }> = [
  // Hand / bionic hand (includes typos like bionc, bionnic, bionicc)
  { family: "hand", pattern: /\b(bion+i+c+|bionc|prosthet\w*|robot(?:ic)?\s*hand|mech(?:anical)?\s*hand|artificial\s*hand|hand)\b/i },
  // Aircraft (before drone so "aeroplane" / "fixed-wing plane" resolves cleanly)
  { family: "aircraft", pattern: /\b(aeroplane|aeroplan|airplane|airplan|jet|glider|fighter\s*jet|biplane|airliner|seaplane|plane)\b/i },
  // Drone / multirotor (includes fixed-wing drone, hexacopter, octocopter, tricopter, gimbal)
  { family: "drone", pattern: /\b(quadcopter|quadcoptor|quad|hexacopter|hexacoptor|octocopter|octocoptor|tricopter|tricoptor|multirotor|fixed[\s-]*wing\s*drone|flying\s*wing|vtol|fpv|drone|dron|uav)\b/i },
  // Quadruped / dog robot
  { family: "quadruped", pattern: /\b(quadruped|bot\s*dog|robot\s*dog|robo\s*dog|dog\s*bot|dog\s*robot|dog|canine|puppy|spot)\b/i },
  // Hexapod
  { family: "hexapod", pattern: /\b(hexapod|hexapd|spider\s*(?:robot|bot)?|6[\s-]*leg\w*|six[\s-]*leg\w*)\b/i },
  // Rocket
  { family: "rocket", pattern: /\b(rocket|rockt|missile|spacecraft|booster|launch\s*vehicle|starship)\b/i },
  // Boat
  { family: "boat", pattern: /\b(airboat|boat|catamaran|hovercraft|ship|yacht|patrol\s*boat|submarine)\b/i },
  // Robot arm
  { family: "robot_arm", pattern: /\b(robot\s*arm|robotic\s*arm|arm|gripper|manipulator|pick\s*and\s*place|\d+\s*dof)\b/i },
  // Real armored tracked Tank (before tank_rover and car so "tank" / "RC tank" NEVER fall into rover or car!)
  { family: "tank", pattern: /\b(battle\s*tank|main\s*battle\s*tank|mbt|panzer|army\s*tank|rc\s*tank|tank\s*destroyer|recon\s*tank|tracked\s*tank|tank)\b/i },
  // Wheeled / autonomous Rover (obstacle-avoiding robot car, line follower, self-balancing)
  { family: "tank_rover", pattern: /\b(rover|ugv|4wd|tracked|obstacle|obstacke|avoiding|line\s*follow(?:er)?|line-follow(?:er)?|linebot|self[\s-]*balanc|self[\s-]*balnc)\b/i },
  // Humanoid / general Robot
  { family: "humanoid", pattern: /\b(humanoid|biped(?:al)?|android|mech|cyborg|robot|robt|bot)\b/i },
  // Everyday electronics
  { family: "plant_watering", pattern: /\b(plant\s*water(?:er|ing)?|waterer|watering|irrigation|soil\s*moisture|hydroponic|smart\s*garden|drip)\b/i },
  { family: "weather_station", pattern: /\b(weather|anemometer|bme280|dht\d*|baromet\w*|air\s*quality|climate\s*station)\b/i },
  { family: "smart_dustbin", pattern: /\b(dustbin|trash\s*can|waste\s*bin|smart\s*bin|auto\s*lid|garbage)\b/i },
  { family: "solar_tracker", pattern: /\b(solar\s*track\w*|sun\s*track\w*|heliostat)\b/i },
  { family: "smart_lamp", pattern: /\b(desk\s*lamp|smart\s*lamp|night\s*light|led\s*lamp|reading\s*light|lamp)\b/i },
  // Car & brand-style silhouettes (NEVER stripped; style words preserved in style_keywords!)
  { family: "car", pattern: /\b(f1|f-1|formula|batmobile|gothic|dark[\s-]*hero|audi|r8|ferrari|lamborghini|porsche|bugatti|mclaren|supercar|hypercar|mid[\s-]*engine|muscle|mustang|dodge|challenger|camaro|corvette|sedan|hatchback|suv|pickup|truck|rally|tesla|cybertruck|supra|gtr|drift|buggy|rc\s*car|race\s*car|car)\b/i },
];

const STYLE_TOKEN_RE =
  /\b(batmobile|dark|gothic|stealth|audi|r8|ferrari|lamborghini|porsche|bugatti|mclaren|supercar|hypercar|mid[\s-]*engine|wedge|wide|low|long|muscle|mustang|dodge|challenger|camaro|corvette|sedan|hatchback|suv|pickup|truck|rally|f1|f-1|formula|open[\s-]*wheel|twin[\s-]*boom|fixed[\s-]*wing|flying[\s-]*wing|vtol|gimbal|camera|freestyle|racing|stretched|true[\s-]*x|h[\s-]*frame|hex|octo|tri|jet|glider|prop|airboat|catamaran|bionic|prosthetic|tail\s*fins?|big\s*fins?|side\s*blades?|spoiler|haunches|scoop|canopy|futuristic|sleek|aggressive|armored|heavy|compact|mini|modular|solar)\b/gi;

const FEATURE_RULES: Array<{ label: string; pattern: RegExp }> = [
  { label: "tail fins", pattern: /\b(tail\s*fins?|big\s*fins?|twin\s*fins?|fin|fins|batmobile)\b/i },
  { label: "spoiler", pattern: /\b(spoiler|rear\s*wing|wing)\b/i },
  { label: "side blades", pattern: /\b(side\s*blades?|intake\s*blades?|r8|mid[\s-]*engine)\b/i },
  { label: "camera gimbal", pattern: /\b(gimbal|camera|fpv|cam)\b/i },
  { label: "cargo bed", pattern: /\b(pickup|truck|cargo\s*bed|bed)\b/i },
  { label: "canopy", pattern: /\b(canopy|cockpit|visor)\b/i },
  { label: "5 fingers", pattern: /\b(5\s*fingers?|five\s*fingers?|hand|bion+i+c+|bionc|prosthet\w*)\b/i },
  { label: "propeller", pattern: /\b(prop(?:eller)?|rotor)\b/i },
  { label: "wings", pattern: /\b(aeroplane|airplane|plane|glider|wings?|fixed[\s-]*wing|flying[\s-]*wing)\b/i },
  { label: "gripper", pattern: /\b(gripper|claw|jaw|arm)\b/i },
  { label: "turret", pattern: /\b(turret|tank)\b/i },
  { label: "solar panel", pattern: /\b(solar|panel)\b/i },
  { label: "oled screen", pattern: /\b(oled|lcd|display|screen)\b/i },
  { label: "water pump", pattern: /\b(pump|water(?:er|ing)?|irrigation)\b/i },
  { label: "light bar", pattern: /\b(light\s*bar|headlights?|led)\b/i },
];

export function buildBriefFromIdea(rawIdea: string): DesignBrief {
  const cleaned = rawIdea.trim().replace(/\s+/g, " ") || "Custom Concept";
  const lower = cleaned.toLowerCase();

  let family: DesignFamilyId = "freeform";
  for (const rule of FAMILY_SYNONYM_RULES) {
    if (rule.pattern.test(lower)) {
      family = rule.family;
      break;
    }
  }

  // Extract preserved style keywords (never discard user phrasing!)
  const styleSet = new Set<string>();
  const matches = cleaned.match(STYLE_TOKEN_RE);
  if (matches) {
    for (const m of matches) styleSet.add(m.toLowerCase());
  }
  if (family === "car" && /batmobile|dark[\s-]*hero|gothic/i.test(lower)) {
    styleSet.add("long-low");
    styleSet.add("twin-tail-fins");
  }
  if (family === "car" && /r8|mid[\s-]*engine|audi/i.test(lower)) {
    styleSet.add("wide-rear-haunches");
    styleSet.add("side-blades");
  }

  // Extract must-have features
  const mustHave: string[] = [];
  for (const f of FEATURE_RULES) {
    if (f.pattern.test(lower) && !mustHave.includes(f.label)) {
      mustHave.push(f.label);
    }
  }

  // Extract count hints
  const countHints: DesignBrief["count_hints"] = {};
  if (/\bhexacopter|hex\b/i.test(lower)) countHints.rotors = 6;
  else if (/\boctocopter|octo\b/i.test(lower)) countHints.rotors = 8;
  else if (/\btricopter|tri\b/i.test(lower)) countHints.rotors = 3;
  else if (/\bquad|quadcopter|drone\b/i.test(lower) && !/fixed[\s-]*wing|flying[\s-]*wing/i.test(lower)) countHints.rotors = 4;

  const explicitFingerMatch = lower.match(/\b(\d+)\s*fingers?\b/);
  if (explicitFingerMatch) countHints.fingers = Math.min(10, Math.max(1, Number(explicitFingerMatch[1])));
  else if (family === "hand") countHints.fingers = 5;

  if (family === "quadruped") countHints.legs = 4;
  else if (family === "hexapod") countHints.legs = 6;
  else if (family === "humanoid") countHints.legs = 2;

  if (family === "car") countHints.wheels = 4;
  else if (family === "tank_rover") countHints.wheels = 4;
  else if (family === "tank") countHints.wheels = 10;

  const explicitServoMatch = lower.match(/\b(\d+)\s*servos?\b/);
  if (explicitServoMatch) countHints.servos = Math.min(32, Math.max(1, Number(explicitServoMatch[1])));

  // Size hint parsing (e.g. "250x160mm" or "30cm")
  let sizeHint: [number, number, number] | null = null;
  const pair = lower.match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?/);
  if (pair) {
    const mult = pair[3] === "m" ? 1000 : pair[3] === "cm" ? 10 : 1;
    sizeHint = [
      Math.min(2000, Math.max(20, Math.round(Number(pair[1]) * mult))),
      120,
      Math.min(2000, Math.max(20, Math.round(Number(pair[2]) * mult))),
    ];
  }

  const mood = /dark|gothic|batmobile|stealth|aggressive|tank/i.test(lower)
    ? "stealth-aggressive"
    : /cute|pet|toy|desk|lamp/i.test(lower)
      ? "friendly-desktop"
      : /race|racing|f1|supercar|r8|ferrari/i.test(lower)
        ? "aerodynamic-sleek"
        : "clean-technical";

  return {
    family,
    object_name: cleaned.slice(0, 80),
    style_keywords: Array.from(styleSet).slice(0, 16),
    must_have_features: mustHave.slice(0, 16),
    count_hints: countHints,
    size_hint_mm: sizeHint,
    mood,
    notes: "Derived deterministically from user prompt synonyms; style keywords preserved.",
  };
}
