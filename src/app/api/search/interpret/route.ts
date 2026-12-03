import { NextResponse } from "next/server";
import { z } from "zod";
import { getServerSearchIndex } from "@/lib/search/index-builder";
import { runLocalSearch } from "@/lib/search/engine";
import {
  interpretSearchWithGemini,
  type CatalogueContext,
} from "@/lib/search/intent";
import { SEARCH_CONFIG, sanitizeSearchQuery } from "@/lib/search/config";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { getCurrentUserAndProfile } from "@/lib/security/auth";

const interpretRequestSchema = z.object({
  query: z.string().max(200),
  kitLimit: z.number().int().min(1).max(250).optional(),
  productLimit: z.number().int().min(1).max(100).optional(),
});

function buildCatalogueContext(
  payload: Awaited<ReturnType<typeof getServerSearchIndex>>["payload"]
): CatalogueContext {
  const categories = payload.categories.map((c) => c.slug || c.name).filter(Boolean);
  const projectTypes = Array.from(
    new Set(
      payload.items
        .map((i) => i.projectType)
        .filter((v): v is string => Boolean(v))
    )
  );
  const brands = Array.from(
    new Set(
      payload.items
        .map((i) => i.brand)
        .filter((v): v is string => Boolean(v))
    )
  );
  return { categories, projectTypes, brands };
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const allowed = await checkRateLimit(`search-interpret:${ip}`, 30, 60);
    if (!allowed) {
      return NextResponse.json({ ok: true, fallback: true, results: null });
    }

    const body = await request.json().catch(() => null);
    const parsed = interpretRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ ok: true, fallback: true, results: null });
    }

    const cleaned = sanitizeSearchQuery(parsed.data.query);
    if (cleaned.length < SEARCH_CONFIG.aiInterpretMinChars) {
      return NextResponse.json({ ok: true, fallback: true, results: null });
    }

    const kitLimit = parsed.data.kitLimit ?? SEARCH_CONFIG.pageLimits.kits;
    const productLimit = parsed.data.productLimit ?? SEARCH_CONFIG.pageLimits.products;

    const { user } = await getCurrentUserAndProfile(request).catch(() => ({
      user: null,
    }));
    const { payload, engine, vocabulary } = await getServerSearchIndex();
    const context = buildCatalogueContext(payload);

    const interpretation = await interpretSearchWithGemini(cleaned, context, {
      ip,
      userId: user?.id,
    });

    if (
      interpretation &&
      interpretation.intent !== "unknown" &&
      interpretation.confidence >= 0.35
    ) {
      let localRes = runLocalSearch(engine, payload.items, interpretation.correctedQuery, {
        categories: payload.categories,
        synonyms: payload.synonyms,
        vocabulary,
        fallbackConfig: payload.fallbackConfig,
        kitLimit,
        productLimit,
      });

      // If correctedQuery didn't match Step 1, try keywords
      if (
        (localRes.stepUsed !== 1 || localRes.totalKits + localRes.totalProducts === 0) &&
        interpretation.keywords.length > 0
      ) {
        const kwRes = runLocalSearch(
          engine,
          payload.items,
          interpretation.keywords.join(" "),
          {
            categories: payload.categories,
            synonyms: payload.synonyms,
            vocabulary,
            fallbackConfig: payload.fallbackConfig,
            kitLimit,
            productLimit,
          }
        );
        if (kwRes.stepUsed === 1 && kwRes.totalKits + kwRes.totalProducts > 0) {
          localRes = kwRes;
        }
      }

      if (localRes.stepUsed === 1 && localRes.totalKits + localRes.totalProducts > 0) {
        return NextResponse.json({
          ok: true,
          interpretation: {
            intent: interpretation.intent,
            correctedQuery: interpretation.correctedQuery,
            keywords: interpretation.keywords,
            projectType: interpretation.projectType,
            category: interpretation.category,
            budgetMaxInr: interpretation.budgetMaxInr,
            confidence: interpretation.confidence,
          },
          results: {
            ...localRes,
            stepUsed: 2 as const,
            correctedQuery: interpretation.correctedQuery,
            wasCorrected:
              interpretation.correctedQuery.toLowerCase() !== cleaned.toLowerCase(),
            confidence: interpretation.confidence,
            confidenceLevel: "high" as const,
            needsStep2: false,
            isFallback: false,
          },
        });
      }
    }

    // Silent fallback to Step 3 / Step 4
    const fallbackRes = runLocalSearch(engine, payload.items, cleaned, {
      categories: payload.categories,
      synonyms: payload.synonyms,
      vocabulary,
      fallbackConfig: payload.fallbackConfig,
      kitLimit,
      productLimit,
      fallbackOnEmpty: true,
    });

    return NextResponse.json({
      ok: true,
      interpretation:
        interpretation?.intent === "question"
          ? { intent: interpretation.intent, correctedQuery: interpretation.correctedQuery }
          : null,
      results: {
        ...fallbackRes,
        needsStep2: false,
      },
    });
  } catch {
    // Never expose AI or server errors to the user
    return NextResponse.json({ ok: true, fallback: true, results: null });
  }
}
