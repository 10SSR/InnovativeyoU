import { NextResponse } from "next/server";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { sanitizeSearchQuery } from "@/lib/search/config";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit(`search-log:${ip}`, 60, 60);
    if (!allowed) {
      return NextResponse.json({ ok: false }, { status: 429 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      query?: string;
      resultsCount?: number;
      action?: string;
    };

    const query = sanitizeSearchQuery(typeof body.query === "string" ? body.query : "");
    if (!query || query.length < 1) {
      return NextResponse.json({ ok: true });
    }

    if (isFirebaseAdminConfigured()) {
      const db = getAdminDb();
      await db.collection("search_logs").add({
        query,
        results_count: typeof body.resultsCount === "number" ? body.resultsCount : 0,
        action: typeof body.action === "string" ? body.action.slice(0, 24) : "settle",
        created_at: new Date().toISOString(),
      });
    }

    return NextResponse.json({ ok: true });
  } catch {
    // Analytics failures must never affect search
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
