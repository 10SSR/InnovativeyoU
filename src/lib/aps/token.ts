import "server-only";
import { APS_AUTH_VARS, isAutocadEnabled, requireVars } from "./env";

type Cached = { token: string; expiresAt: number };

let cache: Cached | null = null;
let inflight: Promise<string> | null = null;
const SAFETY_MS = 60_000; // refresh 1 minute before expiry

/** 2-legged (server-to-server) APS token. Cached in memory, server-only. */
export async function getApsToken(): Promise<string> {
  if (!isAutocadEnabled()) throw new Error("AutoCAD feature is disabled");
  if (cache && Date.now() < cache.expiresAt - SAFETY_MS) return cache.token;
  if (inflight) return inflight;
  inflight = fetchToken().finally(() => {
    inflight = null;
  });
  return inflight;
}

async function fetchToken(): Promise<string> {
  requireVars(APS_AUTH_VARS);

  const basic = Buffer.from(
    `${process.env.APS_CLIENT_ID}:${process.env.APS_CLIENT_SECRET}`
  ).toString("base64");

  const res = await fetch(process.env.APS_AUTH_URL!, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "client_credentials",
      scope: process.env.APS_SCOPES!,
    }),
    cache: "no-store",
  });

  // Never include the response body or credentials in the error.
  if (!res.ok) throw new Error(`APS auth failed (HTTP ${res.status})`);

  const data = (await res.json()) as { access_token: string; expires_in: number };
  cache = {
    token: data.access_token,
    expiresAt: Date.now() + data.expires_in * 1000,
  };
  return data.access_token;
}
