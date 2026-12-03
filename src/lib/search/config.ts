export const SEARCH_CONFIG = {
  maxQueryLength: 100,
  minFuzzyLength: 3,
  fuzzyTolerance: 0.22,
  dropdownLimits: {
    kits: 3,
    suggestions: 3,
    products: 6,
  },
  pageLimits: {
    kits: 24,
    products: 48,
  },
  serverFallbackDebounceMs: 135,
  analyticsSettleMs: 800,
  inStockBoost: 1.25,
  weights: {
    name: 5,
    tags: 3.5,
    sku: 3.2,
    brand: 2.5,
    categoryName: 2.2,
    projectType: 2.2,
    shortDescription: 1.2,
  },
} as const;

export const BUILTIN_SYNONYMS: Record<string, string[]> = {
  uno: ["arduino uno", "atmega328p"],
  wifi: ["wi-fi", "esp32", "esp8266", "nodemcu", "wireless"],
  "wi-fi": ["wifi", "esp32", "esp8266", "wireless"],
  "dc motor": ["geared motor", "bo motor", "n20"],
  "geared motor": ["dc motor", "bo motor", "n20"],
  ultrasonic: ["hc-sr04", "distance sensor", "sonar"],
  lipo: ["lithium polymer", "3s", "drone battery"],
  "motor driver": ["l298n", "tb6612fng", "h-bridge", "esc"],
  drone: ["quadcopter", "bldc", "esc", "propeller", "f450", "fpv"],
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
    pattern: /\b(detect\s*obstacles?|avoid\s*obstacles?|obstacle\s*avoiding)\b/i,
    keywords: ["hc-sr04", "ultrasonic", "ir", "obstacle", "robot"],
    suggestedCategory: "sensors",
    label: "Obstacle detection sensors & kits",
  },
  {
    pattern: /\b(measure\s*temp|temperature|humidity|weather|climate)\b/i,
    keywords: ["dht22", "bme280", "temperature", "humidity", "weather"],
    suggestedCategory: "sensors",
    label: "Temperature & weather sensors",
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
    label: "Gas & air quality sensors",
  },
  {
    pattern: /\b(small\s*robot|mini\s*robot|robot\s*motor)\b/i,
    keywords: ["bo motor", "n20", "l298n", "tb6612fng", "2wd", "robot"],
    suggestedCategory: "motors",
    label: "Motors for small robots",
  },
  {
    pattern: /\b(build\s*a?\s*drone|quadcopter|fpv)\b/i,
    keywords: ["drone", "bldc", "esc", "propeller", "f450", "lipo"],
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
