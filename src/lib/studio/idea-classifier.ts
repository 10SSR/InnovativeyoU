export interface IdeaClarityResult {
  kind: "buildable" | "conversational";
  reply?: string;
  examples?: string[];
  isBrandStyle?: boolean;
}

export const EXAMPLE_IDEAS: string[] = [
  "Obstacle-avoiding robot car with Arduino Uno",
  "Quadcopter drone with ESP32 and FPV camera",
  "Weather station with ESP32 and OLED display",
];

const GREETING_RE =
  /^(hi+|hey+|hello+|yo+|hola|namaste|sup|good\s*(morning|afternoon|evening)|howdy|what'?s\s*up|help|test|testing|ok|okay|yes|no|thanks?|thank\s*you|bye|lol|haha|hmm+)[\s!.,?]*$/i;

const KEYBOARD_MASH_RE =
  /^(asdf[a-z]{0,4}|qwerty?[a-z]{0,4}|zxcv[a-z]{0,4}|hjkl[a-z]{0,4}|jkl;+|abcd+|1234+|aaaa+|xxxx+|foo|bar|baz|blah+|meh+|idk)[\s!.,?]*$/i;

const BRAND_STYLE_RE =
  /\b(f1|f-1|formula\s*1|dodge|challenger|mustang|camaro|ferrari|porsche|lamborghini|bugatti|audi|r8|bmw|mercedes|tesla|cybertruck|batmobile|supra|gtr|gt-r|corvette|jeep|rover|mclaren|red\s*bull|iron\s*man|star\s*wars|millennium\s*falcon)\b/i;

const HARDWARE_HINT_RE =
  /\b(robot|bot|car|rc|drone|quad|copter|uav|arm|servo|motor|wheel|sensor|esp32|esp8266|arduino|pico|rpi|raspberry|oled|lcd|display|screen|led|light|lamp|weather|plant|water|pump|soil|temp|humidity|ultrasonic|camera|pan|tilt|gimbal|hexapod|spider|walker|balanc|segway|pid|line|follow|rover|tank|chassis|enclosure|box|case|stand|mount|holder|station|clock|alarm|tracker|smart|auto|controller|battery|lipo|solar|fan|heater|cooler|printer|cnc|slider|turret|launcher|boat|plane|glider|rocket|bike|scooter|skateboard|button|buzzer|speaker|mic|gps|rfid|nfc|bluetooth|wifi|zigbee|lora|relay|switch|dimmer|meter|gauge|scale|feeder|dispenser|door|lock|gate|curtain|blind|cat|dog|pet|garden|hydroponic|greenhouse)\b/i;

export function isBrandStyleIdea(idea: string): boolean {
  return BRAND_STYLE_RE.test(idea);
}

/**
 * Cheap deterministic clarity classifier.
 * - Truly non-buildable inputs ("asdf", greetings, punctuation-only) receive a
 *   friendly conversational reply with 3 tappable example ideas (NOT an error).
 * - Any idea that looks buildable (even short/typo/brand-style like "F1 RC CAR")
 *   immediately proceeds to planning/building without interrogating the user.
 */
export function classifyIdeaClarity(rawIdea: string): IdeaClarityResult {
  const trimmed = rawIdea.trim();
  const isBrandStyle = isBrandStyleIdea(trimmed);

  // Only non-alphanumeric characters
  const alnum = trimmed.replace(/[^a-zA-Z0-9]/g, "");
  if (alnum.length < 2) {
    return {
      kind: "conversational",
      reply:
        "Tell me what hardware project you'd like to design — here are three ideas to start with:",
      examples: EXAMPLE_IDEAS,
    };
  }

  // Repeated single character (e.g. "aaaaa", "11111")
  if (/^(.)\1+$/.test(alnum)) {
    return {
      kind: "conversational",
      reply:
        "I didn't quite catch a project idea there. Tap one of these examples or describe what you want to build:",
      examples: EXAMPLE_IDEAS,
    };
  }

  // Greetings or keyboard mash
  if (GREETING_RE.test(trimmed) || KEYBOARD_MASH_RE.test(trimmed)) {
    return {
      kind: "conversational",
      reply: GREETING_RE.test(trimmed)
        ? "Hey! Describe any electronics or robotics project and I'll sketch the 2D drawing, parts list, and 3D concept. Want to try one of these?"
        : "That didn't look like a project idea yet. Pick one of these examples or tell me what you want to build:",
      examples: EXAMPLE_IDEAS,
    };
  }

  // Single short word with no hardware hint and no brand style
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length === 1 && alnum.length <= 5 && !HARDWARE_HINT_RE.test(trimmed) && !isBrandStyle) {
    // Allow consonant/vowel mash like "xzqvk" or random short token
    const hasVowel = /[aeiouy]/i.test(alnum);
    if (!hasVowel || /^(hmm|meh|nah|yup|nope|wat|why|who|test|demo|stuff|thing|cool|nice)$/i.test(alnum)) {
      return {
        kind: "conversational",
        reply:
          "Tell me a bit more about what you want to build — or tap one of these starter ideas:",
        examples: EXAMPLE_IDEAS,
      };
    }
  }

  return {
    kind: "buildable",
    isBrandStyle,
  };
}
