import { NextResponse } from "next/server";
import { hasGeminiApiKey } from "@/lib/ai/gemini-balancer";
import { isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getStudioConfig } from "@/lib/studio/config";

export async function GET() {
  const cfg = getStudioConfig();
  return NextResponse.json(
    {
      ok: true,
      service: "concept-studio",
      firebaseConfigured: isFirebaseAdminConfigured(),
      modelConfigured: hasGeminiApiKey(),
      plannerModel: cfg.plannerModel,
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
