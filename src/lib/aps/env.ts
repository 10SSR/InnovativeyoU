import "server-only";

// Env var groups. Only NAMES are ever logged or returned, never values.
export const APS_AUTH_VARS = [
  "APS_CLIENT_ID",
  "APS_CLIENT_SECRET",
  "APS_AUTH_URL",
  "APS_SCOPES",
] as const;

export const APS_STORAGE_VARS = ["APS_BUCKET_KEY", "APS_REGION"] as const;

export const APS_DA_VARS = [
  "APS_DA_BASE_URL",
  "APS_DA_NICKNAME",
  "APS_DA_ENGINE",
  "APS_DA_APPBUNDLE_ID",
  "APS_DA_ACTIVITY_ID",
  "APS_DA_ALIAS",
] as const;

export function isAutocadEnabled(): boolean {
  return process.env.FEATURE_AUTOCAD_ENABLED === "true";
}

export function missingVars(keys: readonly string[]): string[] {
  return keys.filter((k) => !process.env[k]?.trim());
}

export function requireVars(keys: readonly string[]): void {
  const missing = missingVars(keys);
  if (missing.length > 0) {
    throw new Error(`Missing env vars: ${missing.join(", ")}`);
  }
}
