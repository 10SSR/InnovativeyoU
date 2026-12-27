export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { getServerEnv } = await import("@/lib/env");
    try {
      getServerEnv();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const isOnlyMissingGemini =
        process.env.NODE_ENV !== "production" &&
        message.includes("GEMINI_API_KEY") &&
        !message.includes("FIREBASE_") &&
        !message.includes("NEXT_PUBLIC_");

      if (isOnlyMissingGemini) {
        console.warn(
          "[startup] Running in dev without GEMINI_API_KEY. AI endpoints will return 503/fallback until a local key is set."
        );
        return;
      }
      throw err;
    }
  }
}
