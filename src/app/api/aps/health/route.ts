import { NextResponse } from "next/server";
import {
  APS_AUTH_VARS,
  APS_STORAGE_VARS,
  APS_DA_VARS,
  isAutocadEnabled,
  missingVars,
} from "@/lib/aps/env";
import { getApsToken } from "@/lib/aps/token";
import { getCurrentUserAndProfile } from "@/lib/security/auth";

async function requireAdmin(req: Request): Promise<boolean> {
  const { user, profile } = await getCurrentUserAndProfile(req);
  return Boolean(user && profile && profile.role === "admin");
}

export async function GET(req: Request) {
  if (!(await requireAdmin(req))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!isAutocadEnabled()) {
    return NextResponse.json({ enabled: false });
  }

  const missing = {
    auth: missingVars(APS_AUTH_VARS),
    storage: missingVars(APS_STORAGE_VARS),
    designAutomation: missingVars(APS_DA_VARS),
  };

  let tokenOk = false;
  let tokenError: string | null = null;
  try {
    await getApsToken();
    tokenOk = true;
  } catch (e) {
    tokenError = e instanceof Error ? e.message : "unknown error";
  }

  // Booleans and variable NAMES only. Never return the token or any value.
  return NextResponse.json({ enabled: true, missing, tokenOk, tokenError });
}
