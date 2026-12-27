import { NextResponse } from "next/server";
import { getGeminiPoolStatus, hasGeminiApiKey } from "@/lib/ai/gemini-balancer";

export async function GET() {
  const requiredEnvKeys = [
    "NEXT_PUBLIC_APP_URL",
    "NEXT_PUBLIC_FIREBASE_API_KEY",
    "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
    "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
    "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
    "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
    "NEXT_PUBLIC_FIREBASE_APP_ID",
    "FIREBASE_PROJECT_ID",
    "FIREBASE_CLIENT_EMAIL",
    "FIREBASE_PRIVATE_KEY",
    "GEMINI_MODEL",
  ];

  const missingRequired = requiredEnvKeys.filter((k) => !process.env[k]);
  if (!hasGeminiApiKey()) {
    missingRequired.push("GEMINI_API_KEY");
  }

  return NextResponse.json(
    {
      status: "ok",
      service: "InnovativeyoU",
      backend: "Firebase",
      envConfigured: missingRequired.length === 0,
      missingRequired,
      geminiPool: getGeminiPoolStatus(),
      optionalServices: {
        razorpay: Boolean(
          process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
        ),
        resend: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
      },
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
