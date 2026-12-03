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
      correctedQuery?: string | null;
      stepUsed?: number;
      resultsCount?: number;
      clickedItemId?: string | null;
      clickedItemName?: string | null;
      action?: string;
    };

    const query = sanitizeSearchQuery(typeof body.query === "string" ? body.query : "");
    if (!query || query.length < 1) {
      return NextResponse.json({ ok: true });
    }

    const correctedQuery =
      typeof body.correctedQuery === "string" && body.correctedQuery.trim()
        ? sanitizeSearchQuery(body.correctedQuery)
        : null;

    const stepUsed =
      typeof body.stepUsed === "number" && [1, 2, 3, 4].includes(body.stepUsed)
        ? body.stepUsed
        : 1;

    if (isFirebaseAdminConfigured()) {
      const db = getAdminDb();
      await db.collection("search_logs").add({
        query,
        corrected_query: correctedQuery,
        step_used: stepUsed,
        results_count: typeof body.resultsCount === "number" ? body.resultsCount : 0,
        clicked_item_id:
          typeof body.clickedItemId === "string" ? body.clickedItemId.slice(0, 80) : null,
        clicked_item_name:
          typeof body.clickedItemName === "string" ? body.clickedItemName.slice(0, 120) : null,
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
