import { NextResponse } from "next/server";
import { runSmartSearch } from "@/lib/search/query";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { SEARCH_CONFIG, sanitizeSearchQuery } from "@/lib/search/config";

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const allowed = await checkRateLimit(`search:${ip}`, 90, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many search requests" }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const q = sanitizeSearchQuery(searchParams.get("q") ?? "");
  const suggest = searchParams.get("suggest") === "1";
  const categorySlug = searchParams.get("category") ?? undefined;
  const inStockOnly = searchParams.get("inStock") === "1";
  const bypassTypoCorrection = searchParams.get("exact") === "1";

  const result = await runSmartSearch({
    query: q,
    categorySlug,
    inStockOnly,
    kitLimit: suggest ? SEARCH_CONFIG.dropdownLimits.kits : SEARCH_CONFIG.pageLimits.kits,
    productLimit: suggest ? SEARCH_CONFIG.dropdownLimits.products : SEARCH_CONFIG.pageLimits.products,
    logSearch: !suggest,
    bypassTypoCorrection,
  });

  return NextResponse.json(result);
}
