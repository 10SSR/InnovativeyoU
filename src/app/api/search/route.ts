import { NextResponse } from "next/server";
import { runSmartSearch } from "@/lib/search/query";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const allowed = await checkRateLimit(`search:${ip}`, 60, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many search requests" }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q") ?? "";
  const suggest = searchParams.get("suggest") === "1";
  const categorySlug = searchParams.get("category") ?? undefined;
  const inStockOnly = searchParams.get("inStock") === "1";

  const result = await runSmartSearch({
    query: q,
    categorySlug,
    inStockOnly,
    limit: suggest ? 6 : 24,
    logSearch: !suggest,
  });

  return NextResponse.json(result);
}
