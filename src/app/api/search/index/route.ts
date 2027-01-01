import { NextResponse } from "next/server";
import { getServerSearchIndex } from "@/lib/search/index-builder";
import { getEffectiveShopMode } from "@/lib/shop-mode.server";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  const ip = getClientIp(request);
  const allowed = await checkRateLimit(`search-index:${ip}`, 120, 60);
  if (!allowed) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  const { searchParams } = new URL(request.url);
  const versionOnly = searchParams.get("versionOnly") === "1";

  const [{ payload }, shopMode] = await Promise.all([
    getServerSearchIndex(),
    getEffectiveShopMode(),
  ]);

  if (versionOnly) {
    return NextResponse.json(
      { version: payload.version, generatedAt: payload.generatedAt },
      {
        headers: {
          "Cache-Control": "public, max-age=30, stale-while-revalidate=60",
        },
      }
    );
  }

  const safePayload =
    shopMode === "live"
      ? payload
      : {
          ...payload,
          items: payload.items.map((item) => ({
            ...item,
            pricePaise: 0,
            mrpPaise: 0,
            discountPercent: 0,
            stockQty: 0,
            inStock: false,
          })),
        };

  const isDegraded = payload.version.endsWith("-degraded");
  return NextResponse.json(safePayload, {
    headers: {
      "Cache-Control": isDegraded ? "no-store" : "public, max-age=60, stale-while-revalidate=300",
    },
  });
}
