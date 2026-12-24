import "server-only";
import crypto from "node:crypto";
import { z } from "zod";
import {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_SECONDS,
  RESERVED_USERNAMES,
} from "./constants";
import { checkRateLimit } from "@/lib/security/rate-limit";

export const USERNAME_REGEX = /^[a-z0-9](?:[a-z0-9._]{1,22}[a-z0-9])$/;

export function validateUsernameFormat(raw: string): {
  ok: boolean;
  username: string;
  error?: string;
} {
  const username = raw.trim().toLowerCase();
  if (username.length < 3 || username.length > 24) {
    return { ok: false, username, error: "Username must be 3 to 24 characters." };
  }
  if (!USERNAME_REGEX.test(username)) {
    return {
      ok: false,
      username,
      error: "Use lowercase letters, numbers, dots, or underscores. Must start and end with a letter or number.",
    };
  }
  if (username.includes("..") || username.includes("__")) {
    return { ok: false, username, error: "Avoid consecutive dots or underscores." };
  }
  if (RESERVED_USERNAMES.has(username)) {
    return { ok: false, username, error: "That username is reserved." };
  }
  return { ok: true, username };
}

/**
 * Computes whether a date of birth string (YYYY-MM-DD) indicates under 18.
 * We store ONLY the resulting boolean (`isMinor`) in Firestore, never the DOB itself.
 */
export function computeIsMinor(dobString: string): {
  ok: boolean;
  isMinor: boolean;
  error?: string;
} {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dobString.trim());
  if (!match) {
    return { ok: false, isMinor: false, error: "Please enter a valid date of birth." };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dob = new Date(Date.UTC(year, month - 1, day));
  if (
    Number.isNaN(dob.getTime()) ||
    dob.getUTCFullYear() !== year ||
    dob.getUTCMonth() !== month - 1 ||
    dob.getUTCDate() !== day
  ) {
    return { ok: false, isMinor: false, error: "Please enter a valid calendar date." };
  }

  const now = new Date();
  if (dob.getTime() > now.getTime()) {
    return { ok: false, isMinor: false, error: "Date of birth cannot be in the future." };
  }
  if (year < 1900) {
    return { ok: false, isMinor: false, error: "Please enter a realistic birth year." };
  }

  const age =
    now.getUTCFullYear() -
    year -
    (now.getUTCMonth() + 1 < month ||
    (now.getUTCMonth() + 1 === month && now.getUTCDate() < day)
      ? 1
      : 0);

  if (age < 13) {
    return {
      ok: false,
      isMinor: true,
      error: "You must be at least 13 years old to join the community.",
    };
  }

  return { ok: true, isMinor: age < 18 };
}

/**
 * Default banned-word list (configurable via COMMUNITY_BANNED_WORDS comma-separated env var).
 * Flagged items are sent to the moderation queue rather than silently deleted.
 */
const DEFAULT_BANNED_WORDS = [
  "free money",
  "whatsapp me for",
  "telegram @",
  "crypto giveaway",
  "double your money",
  "send otp",
  "share your password",
  "dm for hack",
];

function getBannedWords(): string[] {
  const fromEnv = process.env.COMMUNITY_BANNED_WORDS;
  if (fromEnv && fromEnv.trim()) {
    return fromEnv
      .split(",")
      .map((w) => w.trim().toLowerCase())
      .filter(Boolean);
  }
  return DEFAULT_BANNED_WORDS;
}

export interface SpamCheckResult {
  flagged: boolean;
  reasons: string[];
}

export function checkSpam(text: string, recentTexts: string[] = []): SpamCheckResult {
  const reasons: string[] = [];
  const normalized = text.trim().toLowerCase();

  // 1. Repeated identical text
  if (normalized.length >= 12) {
    const exactMatch = recentTexts.some(
      (prev) => prev.trim().toLowerCase() === normalized
    );
    if (exactMatch) {
      reasons.push("repeated_text");
    }
  }

  // 2. Too many links (> 3 URLs)
  const urlMatches = text.match(/https?:\/\/\S+|www\.\S+/gi) ?? [];
  if (urlMatches.length > 3) {
    reasons.push("too_many_links");
  }

  // 3. Configurable banned-word list
  const banned = getBannedWords();
  for (const word of banned) {
    if (word && normalized.includes(word)) {
      reasons.push("banned_phrase");
      break;
    }
  }

  return { flagged: reasons.length > 0, reasons };
}

/**
 * Extract @mentions (lowercase usernames) from text.
 */
export function extractMentions(text: string): string[] {
  const matches = text.match(/@([a-z0-9][a-z0-9._]{1,22}[a-z0-9])/gi) ?? [];
  const unique = new Set<string>();
  for (const m of matches) {
    unique.add(m.slice(1).toLowerCase());
  }
  return Array.from(unique).slice(0, 15);
}

/**
 * Hash IP address for privacy-preserving per-IP-hash rate limiting on signup/onboarding.
 */
export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT || process.env.FIREBASE_PROJECT_ID || "iyu-community";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex").slice(0, 24);
}

/**
 * Server-side rate limit policies for community actions (per hour and per day).
 */
export const COMMUNITY_RATE_LIMITS = {
  post: {
    hour: { limit: 15, window: 3600 },
    day: { limit: 50, window: 86400 },
    message: "You've shared a lot of posts recently. Please wait a bit and try again.",
  },
  comment: {
    hour: { limit: 60, window: 3600 },
    day: { limit: 250, window: 86400 },
    message: "You're commenting very quickly. Please slow down and try again shortly.",
  },
  follow: {
    hour: { limit: 40, window: 3600 },
    day: { limit: 150, window: 86400 },
    message: "Too many follow requests right now. Please try again later.",
  },
  dm: {
    hour: { limit: 50, window: 3600 },
    day: { limit: 200, window: 86400 },
    message: "You've hit the messaging limit for now. Please try again later.",
  },
  report: {
    hour: { limit: 10, window: 3600 },
    day: { limit: 30, window: 86400 },
    message: "You've submitted several reports recently. Please wait before submitting more.",
  },
  question: {
    hour: { limit: 10, window: 3600 },
    day: { limit: 30, window: 86400 },
    message: "You've asked several questions recently. Please wait a bit before asking another.",
  },
  answer: {
    hour: { limit: 30, window: 3600 },
    day: { limit: 100, window: 86400 },
    message: "You've posted many answers recently. Please slow down a little.",
  },
  ask_iu: {
    hour: { limit: 10, window: 3600 },
    day: { limit: 25, window: 86400 },
    message: "You've reached the Ask IU draft limit for now. Please try again later.",
  },
  onboarding_ip: {
    hour: { limit: 10, window: 3600 },
    day: { limit: 30, window: 86400 },
    message: "Too many profile creations from this network. Please try again later.",
  },
} as const;

export type CommunityRateLimitAction = keyof typeof COMMUNITY_RATE_LIMITS;

export async function enforceCommunityRateLimit(
  action: CommunityRateLimitAction,
  actorKey: string
): Promise<{ allowed: boolean; message?: string }> {
  const policy = COMMUNITY_RATE_LIMITS[action];
  const hourOk = await checkRateLimit(
    `comm:${action}:h:${actorKey}`,
    policy.hour.limit,
    policy.hour.window
  );
  if (!hourOk) {
    return { allowed: false, message: policy.message };
  }
  const dayOk = await checkRateLimit(
    `comm:${action}:d:${actorKey}`,
    policy.day.limit,
    policy.day.window
  );
  if (!dayOk) {
    return { allowed: false, message: policy.message };
  }
  return { allowed: true };
}

/**
 * Pluggable upload safety scanner interface.
 * NOTE: Currently performs strict file-type, size, and declared duration checks ONLY.
 * No automated AI/CSAM/NSFW image classifier is active yet.
 * Wire a provider (e.g. Cloud Vision SafeSearch or external moderation API) via `customSafetyScanner`.
 */
export interface UploadScanInput {
  mimeType: string;
  sizeBytes: number;
  kind: "image" | "video";
  durationSeconds?: number;
  buffer?: Buffer;
}

export interface UploadScanResult {
  allowed: boolean;
  reason?: string;
  scannerActive: "basic_validation_only" | "external_provider";
}

export interface SafetyScanner {
  scan(input: UploadScanInput): Promise<{ allowed: boolean; reason?: string }>;
}

const customSafetyScanner: SafetyScanner | null = null;

export async function scanUpload(input: UploadScanInput): Promise<UploadScanResult> {
  if (input.kind === "image") {
    if (!ALLOWED_IMAGE_TYPES.has(input.mimeType)) {
      return {
        allowed: false,
        reason: "Unsupported image format. Please upload JPEG, PNG, WebP, or GIF.",
        scannerActive: "basic_validation_only",
      };
    }
    if (input.sizeBytes <= 0 || input.sizeBytes > MAX_IMAGE_BYTES) {
      return {
        allowed: false,
        reason: "Image must be smaller than 8 MB.",
        scannerActive: "basic_validation_only",
      };
    }
  } else {
    if (!ALLOWED_VIDEO_TYPES.has(input.mimeType)) {
      return {
        allowed: false,
        reason: "Unsupported video format. Please upload MP4 or WebM.",
        scannerActive: "basic_validation_only",
      };
    }
    if (input.sizeBytes <= 0 || input.sizeBytes > MAX_VIDEO_BYTES) {
      return {
        allowed: false,
        reason: "Video must be smaller than 50 MB.",
        scannerActive: "basic_validation_only",
      };
    }
    if (
      typeof input.durationSeconds === "number" &&
      input.durationSeconds > MAX_VIDEO_SECONDS
    ) {
      return {
        allowed: false,
        reason: `Video must be ${MAX_VIDEO_SECONDS} seconds or shorter.`,
        scannerActive: "basic_validation_only",
      };
    }
  }

  if (customSafetyScanner) {
    const result = await customSafetyScanner.scan(input);
    return { ...result, scannerActive: "external_provider" };
  }

  return {
    allowed: true,
    scannerActive: "basic_validation_only",
  };
}

/**
 * Strip EXIF/GPS/XMP/comment metadata segments from JPEG and PNG images server-side
 * without requiring native image libraries.
 */
export function stripImageExif(buffer: Buffer, mimeType: string): Buffer {
  if (mimeType === "image/jpeg") {
    return stripJpegMetadata(buffer);
  }
  if (mimeType === "image/png") {
    return stripPngMetadata(buffer);
  }
  return buffer;
}

function stripJpegMetadata(buffer: Buffer): Buffer {
  // JPEG must begin with SOI (0xFF 0xD8)
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    return buffer;
  }
  const chunks: Buffer[] = [buffer.subarray(0, 2)];
  let offset = 2;

  while (offset < buffer.length - 1) {
    if (buffer[offset] !== 0xff) {
      // Unexpected byte; return original safely
      return buffer;
    }
    const marker = buffer[offset + 1]!;
    // SOS (0xDA) = start of image scan data; copy the rest verbatim
    if (marker === 0xda) {
      chunks.push(buffer.subarray(offset));
      break;
    }
    // Standalone markers (RST0-7, SOI, EOI, TEM)
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      chunks.push(buffer.subarray(offset, offset + 2));
      offset += 2;
      continue;
    }
    if (offset + 4 > buffer.length) {
      return buffer;
    }
    const segLen = buffer.readUInt16BE(offset + 2);
    const nextOffset = offset + 2 + segLen;
    if (nextOffset > buffer.length || segLen < 2) {
      return buffer;
    }
    // Drop APP1 (EXIF/XMP), APP13 (IPTC), and COM (comments). Keep APP0 (JFIF) and APP2 (ICC profile).
    const shouldDrop = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (!shouldDrop) {
      chunks.push(buffer.subarray(offset, nextOffset));
    }
    offset = nextOffset;
  }

  return Buffer.concat(chunks);
}

function stripPngMetadata(buffer: Buffer): Buffer {
  const pngSig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(pngSig)) {
    return buffer;
  }
  const chunks: Buffer[] = [buffer.subarray(0, 8)];
  let offset = 8;
  const dropTypes = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    const totalLen = 12 + length;
    if (offset + totalLen > buffer.length) {
      return buffer;
    }
    if (!dropTypes.has(type)) {
      chunks.push(buffer.subarray(offset, offset + totalLen));
    }
    offset += totalLen;
    if (type === "IEND") break;
  }

  return Buffer.concat(chunks);
}

export const postMediaSchema = z.object({
  url: z.string().url().max(2048),
  kind: z.enum(["image", "video"]),
  alt: z.string().max(400).default(""),
  w: z.number().int().positive().max(10000).optional(),
  h: z.number().int().positive().max(10000).optional(),
  storagePath: z.string().max(500).optional(),
});

export const partUsedSchema = z.object({
  sku: z.string().min(1).max(80),
  qty: z.number().int().min(1).max(999),
  note: z.string().max(200).optional(),
});

export const createPostSchema = z.object({
  type: z.enum(["photo", "project", "buildlog", "demo", "teammate"]),
  caption: z.string().max(2200).default(""),
  media: z.array(postMediaSchema).max(10).default([]),
  tags: z.array(z.string().min(1).max(40)).max(15).default([]),
  partsUsed: z.array(partUsedSchema).max(40).default([]),
  groupId: z.string().max(120).optional().nullable(),
  visibility: z.enum(["public", "followers", "group"]).optional(),
});

export const createCommentSchema = z.object({
  text: z.string().min(1).max(1000),
  parentId: z.string().max(120).optional().nullable(),
});

export const createQuestionSchema = z.object({
  title: z.string().min(8).max(180),
  body: z.string().min(15).max(5000),
  media: z.array(postMediaSchema).max(6).default([]),
  tags: z.array(z.string().min(1).max(40)).max(10).default([]),
});

export const createAnswerSchema = z.object({
  body: z.string().min(5).max(5000),
});

export const createReportSchema = z.object({
  targetPath: z.string().min(3).max(400),
  targetType: z
    .enum(["post", "comment", "profile", "question", "answer", "message", "story"])
    .optional(),
  reason: z.string().min(2).max(80),
  note: z.string().max(1000).optional().default(""),
});

export const onboardingSchema = z.object({
  username: z.string().min(3).max(24),
  displayName: z.string().min(1).max(60),
  photoURL: z.string().url().max(2048).optional().nullable(),
  bio: z.string().max(280).optional().default(""),
  link: z.string().max(200).optional().default(""),
  interests: z.array(z.string().max(40)).max(16).optional().default([]),
  dob: z.string().min(10).max(10),
  isPrivate: z.boolean().optional(),
  hideLikeCounts: z.boolean().optional(),
});

export const profileUpdateSchema = z.object({
  displayName: z.string().min(1).max(60).optional(),
  photoURL: z.string().url().max(2048).optional().nullable(),
  bio: z.string().max(280).optional(),
  link: z.string().max(200).optional(),
  interests: z.array(z.string().max(40)).max(16).optional(),
  isPrivate: z.boolean().optional(),
  hideLikeCounts: z.boolean().optional(),
});

/**
 * Strip accidental email addresses or phone numbers from public-facing community strings.
 */
export function hasPersonalContactInfo(text: string): boolean {
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/;
  const phoneRegex = /(?:\+91[\s-]?)?[6-9]\d{9}\b/;
  return emailRegex.test(text) || phoneRegex.test(text);
}
