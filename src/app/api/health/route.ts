import { NextResponse } from "next/server";

export async function GET() {
  const requiredEnvKeys = [
    "NEXT_PUBLIC_FIREBASE_API_KEY",
    "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
    "FIREBASE_PROJECT_ID",
    "FIREBASE_CLIENT_EMAIL",
    "FIREBASE_PRIVATE_KEY",
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "NEXT_PUBLIC_RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
  ];

  const configured = requiredEnvKeys.every((k) => Boolean(process.env[k]));

  return NextResponse.json(
    {
      status: "ok",
      service: "InnovativeyoU",
      backend: "Firebase",
      envConfigured: configured,
      timestamp: new Date().toISOString(),
    },
    { status: 200 }
  );
}
