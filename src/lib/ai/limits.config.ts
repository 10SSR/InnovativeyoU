import "server-only";

function parsePositiveInt(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return parsed;
}

export interface AiLimitsConfig {
  /** Lifetime message quota per guest identity. */
  GUEST_MESSAGE_LIMIT: number;
  /** Multiplier applied to GUEST_MESSAGE_LIMIT for the secondary IP-based guest threshold. */
  GUEST_IP_MULTIPLIER: number;
  /** Generous IP-based secondary threshold for guests to prevent trivial cookie clearing while avoiding shared-network blocks. */
  GUEST_IP_MESSAGE_LIMIT: number;
  /** Hidden daily message cap per signed-in user. */
  USER_DAILY_SAFETY_CAP: number;
  /** Per-minute burst limit per user or guest. */
  BURST_LIMIT_PER_MINUTE: number;
  /** Burst window in seconds. */
  BURST_WINDOW_SECONDS: number;
  /** Maximum user prompt character length. */
  MAX_INPUT_CHARS: number;
  /** Maximum output tokens per normal Gemini response. */
  MAX_OUTPUT_TOKENS: number;
  /** Maximum output tokens when global daily budget is exceeded (degraded mode). */
  DEGRADED_MAX_OUTPUT_TOKENS: number;
  /** Global daily estimated token budget across all users before degrading to shorter/cheaper responses. */
  GLOBAL_DAILY_TOKEN_BUDGET: number;
  /** Guest conversation retention in days after last activity. */
  GUEST_RETENTION_DAYS: number;
  /** Approximate token budget for conversation history sent to Gemini. */
  HISTORY_TOKEN_BUDGET: number;
}

export const AI_LIMITS_DEFAULTS: AiLimitsConfig = {
  GUEST_MESSAGE_LIMIT: 5,
  GUEST_IP_MULTIPLIER: 4,
  GUEST_IP_MESSAGE_LIMIT: 20,
  USER_DAILY_SAFETY_CAP: 500,
  BURST_LIMIT_PER_MINUTE: 10,
  BURST_WINDOW_SECONDS: 60,
  MAX_INPUT_CHARS: 2000,
  MAX_OUTPUT_TOKENS: 2048,
  DEGRADED_MAX_OUTPUT_TOKENS: 768,
  GLOBAL_DAILY_TOKEN_BUDGET: 5_000_000,
  GUEST_RETENTION_DAYS: 7,
  HISTORY_TOKEN_BUDGET: 6000,
};

export function getAiLimitsConfig(): AiLimitsConfig {
  const guestMessageLimit = parsePositiveInt(
    process.env.AI_GUEST_MESSAGE_LIMIT,
    AI_LIMITS_DEFAULTS.GUEST_MESSAGE_LIMIT
  );
  const guestIpMultiplier = parsePositiveInt(
    process.env.AI_GUEST_IP_MULTIPLIER,
    AI_LIMITS_DEFAULTS.GUEST_IP_MULTIPLIER
  );
  const guestIpMessageLimit = parsePositiveInt(
    process.env.AI_GUEST_IP_MESSAGE_LIMIT,
    guestMessageLimit * guestIpMultiplier
  );

  return {
    GUEST_MESSAGE_LIMIT: guestMessageLimit,
    GUEST_IP_MULTIPLIER: guestIpMultiplier,
    GUEST_IP_MESSAGE_LIMIT: guestIpMessageLimit,
    USER_DAILY_SAFETY_CAP: parsePositiveInt(
      process.env.AI_USER_DAILY_SAFETY_CAP,
      AI_LIMITS_DEFAULTS.USER_DAILY_SAFETY_CAP
    ),
    BURST_LIMIT_PER_MINUTE: parsePositiveInt(
      process.env.AI_BURST_LIMIT_PER_MINUTE,
      AI_LIMITS_DEFAULTS.BURST_LIMIT_PER_MINUTE
    ),
    BURST_WINDOW_SECONDS: AI_LIMITS_DEFAULTS.BURST_WINDOW_SECONDS,
    MAX_INPUT_CHARS: parsePositiveInt(
      process.env.AI_MAX_INPUT_CHARS,
      AI_LIMITS_DEFAULTS.MAX_INPUT_CHARS
    ),
    MAX_OUTPUT_TOKENS: parsePositiveInt(
      process.env.AI_MAX_OUTPUT_TOKENS,
      AI_LIMITS_DEFAULTS.MAX_OUTPUT_TOKENS
    ),
    DEGRADED_MAX_OUTPUT_TOKENS: parsePositiveInt(
      process.env.AI_DEGRADED_MAX_OUTPUT_TOKENS,
      AI_LIMITS_DEFAULTS.DEGRADED_MAX_OUTPUT_TOKENS
    ),
    GLOBAL_DAILY_TOKEN_BUDGET: parsePositiveInt(
      process.env.AI_GLOBAL_DAILY_TOKEN_BUDGET,
      AI_LIMITS_DEFAULTS.GLOBAL_DAILY_TOKEN_BUDGET
    ),
    GUEST_RETENTION_DAYS: parsePositiveInt(
      process.env.AI_GUEST_RETENTION_DAYS,
      AI_LIMITS_DEFAULTS.GUEST_RETENTION_DAYS
    ),
    HISTORY_TOKEN_BUDGET: parsePositiveInt(
      process.env.AI_HISTORY_TOKEN_BUDGET,
      AI_LIMITS_DEFAULTS.HISTORY_TOKEN_BUDGET
    ),
  };
}
