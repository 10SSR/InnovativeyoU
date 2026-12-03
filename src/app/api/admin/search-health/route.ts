import { NextResponse } from "next/server";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";

interface RawSearchLog {
  query?: string;
  corrected_query?: string | null;
  step_used?: number;
  results_count?: number;
  clicked_item_id?: string | null;
  clicked_item_name?: string | null;
  created_at?: string;
}

export async function GET() {
  const adminUser = await requireAdminUser();
  if (!adminUser) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const db = getAdminDb();
  const [logsSnap, fallbackSnap] = await Promise.all([
    db.collection("search_logs").orderBy("created_at", "desc").limit(300).get(),
    db.collection("site_config").doc("search_fallback").get(),
  ]);

  const typoMap = new Map<
    string,
    {
      query: string;
      correctedQuery: string;
      stepUsed: number;
      count: number;
      totalResults: number;
      clickedItem: string | null;
    }
  >();

  const fallbackMap = new Map<
    string,
    {
      query: string;
      stepUsed: number;
      count: number;
      lastSeen: string;
    }
  >();

  for (const doc of logsSnap.docs) {
    const row = doc.data() as RawSearchLog;
    const q = (row.query ?? "").trim().toLowerCase();
    if (!q) continue;
    const step = row.step_used ?? 1;
    const corrected = row.corrected_query?.trim().toLowerCase() ?? null;

    if (corrected && corrected !== q) {
      const key = `${q}::${corrected}`;
      const prev = typoMap.get(key);
      if (prev) {
        prev.count += 1;
        prev.totalResults += row.results_count ?? 0;
        if (!prev.clickedItem && row.clicked_item_name) {
          prev.clickedItem = row.clicked_item_name;
        }
      } else {
        typoMap.set(key, {
          query: q,
          correctedQuery: corrected,
          stepUsed: step,
          count: 1,
          totalResults: row.results_count ?? 0,
          clickedItem: row.clicked_item_name ?? null,
        });
      }
    }

    if (step === 3 || step === 4) {
      const key = `${q}::${step}`;
      const prev = fallbackMap.get(key);
      if (prev) {
        prev.count += 1;
      } else {
        fallbackMap.set(key, {
          query: q,
          stepUsed: step,
          count: 1,
          lastSeen: row.created_at ?? "",
        });
      }
    }
  }

  const topTyposCorrected = Array.from(typoMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 30)
    .map((t) => ({
      query: t.query,
      correctedQuery: t.correctedQuery,
      stepUsed: t.stepUsed,
      count: t.count,
      avgResults: Math.round(t.totalResults / Math.max(1, t.count)),
      clickedItem: t.clickedItem,
    }));

  const fallbackQueries = Array.from(fallbackMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 30);

  const fallbackData = fallbackSnap.exists
    ? (fallbackSnap.data() as { kitIds?: string[]; productIds?: string[] })
    : { kitIds: [], productIds: [] };

  return NextResponse.json({
    totalLogged: logsSnap.size,
    topTyposCorrected,
    fallbackQueries,
    fallbackConfig: {
      kitIds: Array.isArray(fallbackData.kitIds) ? fallbackData.kitIds : [],
      productIds: Array.isArray(fallbackData.productIds) ? fallbackData.productIds : [],
    },
  });
}
