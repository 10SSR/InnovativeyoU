import "server-only";
import { z } from "zod";
import { clientEnvSchema } from "./env.client";
import { hasGeminiApiKey } from "./ai/gemini-balancer";

export const serverEnvSchema = clientEnvSchema
  .extend({
    FIREBASE_PROJECT_ID: z.string().min(1, "FIREBASE_PROJECT_ID is required"),
    FIREBASE_CLIENT_EMAIL: z.string().min(1, "FIREBASE_CLIENT_EMAIL is required"),
    FIREBASE_PRIVATE_KEY: z.string().min(1, "FIREBASE_PRIVATE_KEY is required"),
    GEMINI_API_KEY: z.string().optional().default(""),
    GEMINI_API_KEYS: z.string().optional().default(""),
    GEMINI_MODEL: z.string().min(1, "GEMINI_MODEL is required (e.g. gemini-2.5-flash)"),
    RAZORPAY_KEY_SECRET: z.string().optional().default(""),
    RAZORPAY_WEBHOOK_SECRET: z.string().optional().default(""),
    RESEND_API_KEY: z.string().optional().default(""),
    EMAIL_FROM: z.string().optional().default(""),
    ADMIN_EMAILS: z
      .string()
      .optional()
      .default("")
      .transform((val) =>
        val
          .split(",")
          .map((e) => e.trim().toLowerCase())
          .filter(Boolean)
      ),
    SENTRY_DSN: z.string().optional().default(""),
    SHOP_MODE: z.enum(["coming_soon", "live"]).optional().default("coming_soon"),
  });

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(raw: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(raw);
  const missingGeminiKey = !hasGeminiApiKey(raw);
  if (!result.success || missingGeminiKey) {
    const missing = result.success
      ? []
      : result.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`);
    if (missingGeminiKey) {
      missing.push("  - GEMINI_API_KEY: GEMINI_API_KEY (or GEMINI_API_KEYS / GEMINI_API_KEY_1..N) is required");
    }
    throw new Error(
      `Invalid or missing server environment variables:\n${missing.join("\n")}\nPlease fill in .env.local using .env.example as a template.`
    );
  }
  return result.data;
}

let cachedServerEnv: ServerEnv | null = null;

export function getServerEnv(): ServerEnv {
  if (cachedServerEnv) return cachedServerEnv;
  cachedServerEnv = parseServerEnv(process.env);
  return cachedServerEnv;
}

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  const adminList = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return adminList.includes(email.trim().toLowerCase());
}
