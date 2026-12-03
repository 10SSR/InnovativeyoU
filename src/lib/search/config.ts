import type { KitBadgeKey } from "@/types/domain";

export const SEARCH_CONFIG = {
  maxQueryLength: 100,
  minFuzzyLength: 3,
  fuzzyTolerance: 0.22,
  dropdownLimits: {
    kits: 4,
    suggestions: 3,
    products: 6,
  },
  pageLimits: {
    kits: 250,
    products: 60,
  },
  serverFallbackDebounceMs: 135,
  analyticsSettleMs: 800,
  inStockBoost: 1.25,
  weights: {
    name: 5,
    tagsText: 3.5,
    sku: 3.2,
    brand: 2.5,
    categoryName: 2.2,
    projectType: 3.0,
    family: 2.8,
    shortDescription: 1.2,
  },
} as const;

export const SUPERLATIVE_BADGE_MAP: { pattern: RegExp; badgeKey: KitBadgeKey }[] = [
  { pattern: /\b(lightest|lightweight|ultra\s*light)\b/i, badgeKey: "lightest" },
  { pattern: /\b(smallest|tiny|palm\s*size|micro)\b/i, badgeKey: "smallest" },
  { pattern: /\b(fastest|speed|high\s*speed|racing)\b/i, badgeKey: "fastest" },
  { pattern: /\b(long\s*flight\s*time|longest\s*flight|longest\s*run|endurance|long\s*range)\b/i, badgeKey: "longest_runtime" },
  { pattern: /\b(most\s*efficient|efficient|efficiency)\b/i, badgeKey: "most_efficient" },
  { pattern: /\b(most\s*powerful|highest\s*watt|high\s*power|heavy\s*lift)\b/i, badgeKey: "most_powerful" },
  { pattern: /\b(cheapest|best\s*value|budget|affordable)\b/i, badgeKey: "best_value" },
  { pattern: /\b(easiest|beginner|first\s*build|no\s*solder)\b/i, badgeKey: "easiest_first_build" },
  { pattern: /\b(most\s*durable|durable|rugged|crash\s*proof)\b/i, badgeKey: "most_durable" },
  { pattern: /\b(camera|photo|aerial\s*photography|cinematic|cinewhoop)\b/i, badgeKey: "best_for_camera" },
];

export const BUILTIN_SYNONYMS: Record<string, string[]> = {
  uno: ["arduino uno", "atmega328p"],
  wifi: ["wi-fi", "esp32", "esp8266", "nodemcu", "wireless"],
  "wi-fi": ["wifi", "esp32", "esp8266", "wireless"],
  "dc motor": ["geared motor", "bo motor", "n20"],
  "geared motor": ["dc motor", "bo motor", "n20"],
  ultrasonic: ["hc-sr04", "distance sensor", "sonar"],
  lipo: ["lithium polymer", "3s", "4s", "drone battery"],
  "motor driver": ["l298n", "tb6612fng", "h-bridge", "esc"],
  drone: ["quadcopter", "quad", "fpv", "multirotor", "uav", "bldc", "esc", "propeller", "f450"],
  quadcopter: ["drone", "fpv", "multirotor"],
  whoop: ["tiny whoop", "micro drone", "indoor drone"],
  cinewhoop: ["ducted drone", "camera drone", "cinematic drone"],
  "rc car": ["remote car", "rc vehicle", "buggy", "crawler", "drift"],
  "remote car": ["rc car", "rc vehicle"],
  "toy car": ["rc car", "diy car", "educational car"],
  // Internal-only IP-safe query mappings (never printed in titles/tags/metadata)
  "f1 car": ["formula-style", "open-wheel", "rc-car", "racer"],
  "formula 1": ["formula-style", "open-wheel", "rc-car", "racer"],
  "formula one": ["formula-style", "open-wheel", "rc-car", "racer"],
  f1: ["formula-style", "open-wheel", "rc-car", "racer"],
  batmobile: ["stealth armored car", "armored car", "rc-car"],
  "bionic hand": ["robotic hand", "robot hand", "prosthetic hand", "flex sensor", "emg"],
  "robot hand": ["bionic hand", "robotic hand", "servo hand"],
  "prosthetic hand": ["bionic hand", "robotic hand", "educational hand"],
  "robotic arm": ["robot arm", "dof arm", "manipulator", "gripper"],
  "line follower": ["line-following", "ir array", "pid robot"],
  "obstacle avoiding": ["ultrasonic robot", "hc-sr04", "autonomous car"],
  "self balancing": ["self-balancing", "imu", "mpu6050", "pid"],
  hexapod: ["spider robot", "walking robot", "18 servo"],
  spider: ["hexapod", "walking robot"],
  "robot dog": ["quadruped", "esp32 walker"],
  solar: ["pv", "photovoltaic", "solar panel"],
  "solar tracker": ["dual-axis", "single-axis", "ldr tracker"],
  "home automation": ["smart home", "relay", "esp32 iot"],
  "smart door lock": ["rfid lock", "keypad lock", "fingerprint lock"],
  "rfid attendance": ["rfid", "rc522", "attendance", "google sheets"],
  "weather station": ["dht22", "bme280", "rain sensor", "iot weather"],
  "smart irrigation": ["soil moisture", "water pump", "plant watering"],
  "gas leak": ["mq-2", "lpg alarm", "fire alarm"],
  "gps tracker": ["neo-6m", "gsm", "vehicle tracker"],
  "blind stick": ["ultrasonic stick", "accessibility", "educational"],
  "mini project": ["mini project", "ece", "eee", "diploma"],
  "final year project": ["major project", "final-year", "capstone"],
  "science exhibition": ["exhibition", "school project", "demo"],
  servo: ["sg90", "mg995", "pwm"],
  "level shifter": ["logic level", "3.3v", "5v"],
  breadboard: ["mb-102", "prototyping"],
};

export interface IntentRule {
  pattern: RegExp;
  keywords: string[];
  suggestedCategory?: string;
  label: string;
}

export const INTENT_RULES: IntentRule[] = [
  {
    pattern: /\b(f1\s*car|formula\s*1|formula\s*one)\b/i,
    keywords: ["formula-style", "open-wheel", "rc-car", "racer"],
    suggestedCategory: "kits",
    label: "Formula-style open-wheel RC car kits",
  },
  {
    pattern: /\b(batmobile|armored\s*car)\b/i,
    keywords: ["stealth armored", "armored", "rc-car"],
    suggestedCategory: "kits",
    label: "Stealth armored RC car kits",
  },
  {
    pattern: /\b(bionic\s*hand|robotic\s*hand|robot\s*hand|prosthetic\s*hand)\b/i,
    keywords: ["bionic", "hand", "flex", "servo", "emg"],
    suggestedCategory: "kits",
    label: "Educational bionic & robotic hand kits",
  },
  {
    pattern: /\b(robotic\s*arm|robot\s*arm|dof\s*arm)\b/i,
    keywords: ["robotic arm", "dof", "servo", "arm"],
    suggestedCategory: "kits",
    label: "Robotic arm kits & manipulators",
  },
  {
    pattern: /\b(detect\s*obstacles?|avoid\s*obstacles?|obstacle\s*avoiding)\b/i,
    keywords: ["hc-sr04", "ultrasonic", "ir", "obstacle", "robot"],
    suggestedCategory: "sensors",
    label: "Obstacle detection sensors & kits",
  },
  {
    pattern: /\b(measure\s*temp|temperature|humidity|weather|climate)\b/i,
    keywords: ["dht22", "bme280", "temperature", "humidity", "weather"],
    suggestedCategory: "sensors",
    label: "Temperature & weather station kits",
  },
  {
    pattern: /\b(control\s*motor.*phone|bluetooth\s*car|smartphone.*robot|wireless\s*robot)\b/i,
    keywords: ["hc-05", "bluetooth", "esp32", "l298n", "motor", "car"],
    suggestedCategory: "communication",
    label: "Phone-controlled robot parts & kits",
  },
  {
    pattern: /\b(line\s*follow|line\s*follower|track\s*line)\b/i,
    keywords: ["ir", "line-following", "bo motor", "l298n", "2wd"],
    suggestedCategory: "kits",
    label: "Line-following robot kits & IR sensors",
  },
  {
    pattern: /\b(gas|smoke|fire|lpg|air\s*quality)\b/i,
    keywords: ["mq-2", "gas", "smoke", "bme280"],
    suggestedCategory: "sensors",
    label: "Gas & air quality sensors & kits",
  },
  {
    pattern: /\b(solar\s*tracker|solar\s*car|solar\s*pump|solar\s*lamp|solar)\b/i,
    keywords: ["solar", "panel", "tracker", "pv"],
    suggestedCategory: "kits",
    label: "Solar energy kits & panels",
  },
  {
    pattern: /\b(home\s*automation|smart\s*home|rfid\s*attendance|smart\s*door|smart\s*irrigation)\b/i,
    keywords: ["iot", "esp32", "automation", "rfid", "smart"],
    suggestedCategory: "kits",
    label: "IoT & smart automation kits",
  },
  {
    pattern: /\b(small\s*robot|mini\s*robot|robot\s*motor)\b/i,
    keywords: ["bo motor", "n20", "l298n", "tb6612fng", "2wd", "robot"],
    suggestedCategory: "motors",
    label: "Motors for small robots",
  },
  {
    pattern: /\b(build\s*a?\s*drone|quadcopter|fpv|whoop|cinewhoop)\b/i,
    keywords: ["drone", "bldc", "esc", "propeller", "f450", "fpv"],
    suggestedCategory: "drone-parts",
    label: "Drone kits & brushless parts",
  },
];

export function sanitizeSearchQuery(raw: string): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .trim()
    .slice(0, SEARCH_CONFIG.maxQueryLength)
    .replace(/\s+/g, " ");
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
