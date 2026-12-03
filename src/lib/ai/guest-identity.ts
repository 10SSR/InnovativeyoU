import "server-only";
import crypto from "crypto";
import { cookies } from "next/headers";

export const GUEST_COOKIE_NAME = "iyou_guest_id";
const GUEST_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365; // 1 year

export function generateGuestId(): string {
  return crypto.randomUUID();
}

export function isValidGuestId(value: string | undefined | null): value is string {
  if (!value) return false;
  return /^[a-zA-Z0-9-]{16,64}$/.test(value);
}

export async function getGuestIdFromCookies(): Promise<string | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(GUEST_COOKIE_NAME)?.value;
  return isValidGuestId(raw) ? raw : null;
}

export function getGuestCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: GUEST_COOKIE_MAX_AGE_SECONDS,
  };
}

/**
 * Computes a salted SHA-256 hash of a client IP address.
 * Raw IP addresses are never stored or logged.
 */
export function hashClientIp(ip: string): string {
  const salt =
    process.env.AI_IP_HASH_SALT ||
    process.env.FIREBASE_PROJECT_ID ||
    "innovativeyou-ai-ip-salt";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}
