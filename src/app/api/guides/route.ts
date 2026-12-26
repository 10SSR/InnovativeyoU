import { PDFDocument } from "pdf-lib";
import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, getAdminStorage, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { loadAndValidateSeed } from "@/lib/catalogue/seed-loader";
import type { CompatComponentInput } from "@/lib/compat/types";
import {
  generateStructuredGuide,
  type CatalogueContextItem,
} from "@/lib/guides/generator";
import { renderGuidePdf, type CataloguePartPricing } from "@/lib/guides/pdf-renderer";
import {
  checkAndIncrementGuideQuota,
  getGuideLimitsConfig,
  refundGuideQuota,
} from "@/lib/guides/limits";
import { renderGuideWithFallback } from "@/lib/reliability/pdf-fallback";
import { toCategorisedError } from "@/lib/reliability/errors";

export const maxDuration = 60;

export async function GET(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json({ error: "Sign in to view your guides." }, { status: 401 });
  }
  if (!isFirebaseAdminConfigured()) {
    return NextResponse.json({ guides: [], remainingToday: getGuideLimitsConfig().DAILY_LIMIT });
  }

  const db = getAdminDb();
  const snap = await db
    .collection("users")
    .doc(user.id)
    .collection("guides")
    .orderBy("createdAt", "desc")
    .limit(50)
    .get();

  const day = new Date().toISOString().slice(0, 10);
  const usageSnap = await db.collection("guide_usage").doc(`${user.id}_${day}`).get();
  const used = usageSnap.exists ? Number(usageSnap.data()?.count ?? 0) : 0;
  const { DAILY_LIMIT } = getGuideLimitsConfig();

  return NextResponse.json({
    guides: snap.docs.map((d) => ({ id: d.id, ...d.data() })),
    remainingToday: Math.max(0, DAILY_LIMIT - used),
    dailyLimit: DAILY_LIMIT,
  });
}

export async function POST(request: Request) {
  const { user } = await getCurrentUserAndProfile(request);
  if (!user) {
    return NextResponse.json(
      { code: "SIGNIN_REQUIRED", error: "Sign in to download guides." },
      { status: 401 }
    );
  }

  const cfg = getGuideLimitsConfig();
  const bodySchema = z.object({
    prompt: z.string().min(4).max(cfg.MAX_PROMPT_CHARS),
    conversationId: z.string().max(128).optional().nullable(),
    guideId: z.string().regex(/^[a-zA-Z0-9_-]{4,64}$/).optional().nullable(),
  });

  const body = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: `Please provide a project description (4–${cfg.MAX_PROMPT_CHARS} characters).` },
      { status: 400 }
    );
  }

  const quota = await checkAndIncrementGuideQuota(user.id);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        code: "RATE_LIMIT_REACHED",
        error: `Daily guide limit reached (${quota.limit} per day). Please try again tomorrow.`,
        remainingToday: 0,
      },
      { status: 429 }
    );
  }

  const guideId =
    parsed.data.guideId || `gd_${crypto.randomBytes(8).toString("hex")}`;

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
      };

      try {
        send({ type: "stage", stage: "writing", message: "Writing guide..." });

        // Load catalogue items from live Firestore or seed fallback
        const seedProducts = loadAndValidateSeed();
        const catalogueContext: CatalogueContextItem[] = [];
        const pricingMap = new Map<string, CataloguePartPricing>();
        const compatInputs: CompatComponentInput[] = [];

        if (isFirebaseAdminConfigured()) {
          try {
            const db = getAdminDb();
            const prodSnap = await db
              .collection("products")
              .where("is_active", "==", true)
              .limit(80)
              .get();
            for (const doc of prodSnap.docs) {
              const d = doc.data();
              const priceInr = Math.round(Number(d.price_paise ?? 0) / 100);
              const availability: "available" | "coming_soon" =
                Number(d.stock_qty ?? 0) > 0 ? "available" : "coming_soon";
              catalogueContext.push({
                sku: String(d.sku ?? doc.id),
                name: String(d.name ?? ""),
                availability,
                priceInr,
                logicLevelV: d.product_electrical?.logic_level_v ?? null,
              });
              pricingMap.set(String(d.sku ?? doc.id), {
                sku: String(d.sku ?? doc.id),
                availability,
                priceInr,
              });
              if (d.product_electrical) {
                compatInputs.push({
                  id: doc.id,
                  name: String(d.name ?? ""),
                  slug: String(d.slug ?? doc.id),
                  quantity: 1,
                  electrical: d.product_electrical,
                });
              }
            }
          } catch {
            // Fall back to seed below
          }
        }

        if (catalogueContext.length === 0) {
          for (const sp of seedProducts.filter((p) => p.published)) {
            const avail: "available" | "coming_soon" =
              sp.availability === "in_stock" ? "available" : "coming_soon";
            catalogueContext.push({
              sku: sp.sku,
              name: sp.name,
              availability: avail,
              priceInr: sp.priceInr,
            });
            pricingMap.set(sp.sku, {
              sku: sp.sku,
              availability: avail,
              priceInr: sp.priceInr,
            });
          }
        }

        const gen = await generateStructuredGuide({
          userId: user.id,
          guideId,
          prompt: parsed.data.prompt,
          catalogueItems: catalogueContext,
          maxSteps: cfg.MAX_STEPS,
          onStage: (stage, message) => {
            send({ type: "stage", stage, message });
          },
        });

        if (!gen.ok) {
          await refundGuideQuota(user.id);
          send({
            type: "error",
            code: gen.stage === "validating" ? "VALIDATION_BLOCKED" : "GENERATION_FAILED",
            stage: gen.stage,
            error: gen.error,
            blockers: gen.blockers,
          });
          controller.close();
          return;
        }

        send({ type: "stage", stage: "pdf", message: "Rendering PDF..." });

        const rendered = await renderGuideWithFallback(gen.guide, {
          guideId,
          warnings: gen.warnings,
          cataloguePricing: pricingMap,
        });
        const pdfBytes = rendered.bytes;
        const pageCount = rendered.pageCount;

        const storagePath = `guides/${user.id}/${guideId}.${rendered.extension}`;
        const downloadUrl = `/api/guides/${guideId}/download?mode=download`;

        if (isFirebaseAdminConfigured()) {
          let savedStoragePath: string | null = null;
          let sizeBytes = pdfBytes.byteLength;

          try {
            const bucket = getAdminStorage().bucket();
            const fileRef = bucket.file(storagePath);
            await fileRef.save(Buffer.from(pdfBytes), {
              contentType: rendered.contentType,
              metadata: {
                cacheControl: "private, max-age=300",
              },
            });
            const [meta] = await fileRef.getMetadata();
            sizeBytes = Number(meta.size ?? pdfBytes.byteLength);
            savedStoragePath = storagePath;
          } catch (storageErr) {
            console.warn(
              "Guide Storage upload failed, falling back to on-demand render from Firestore guideData:",
              storageErr instanceof Error ? storageErr.message : "unknown"
            );
          }

          const db = getAdminDb();
          // Strip any nested undefined fields before writing to Firestore
          const cleanGuideData = JSON.parse(JSON.stringify(gen.guide));
          await db
            .collection("users")
            .doc(user.id)
            .collection("guides")
            .doc(guideId)
            .set({
              guideId,
              title: gen.guide.title,
              difficulty: gen.guide.difficulty,
              estimatedTime: gen.guide.estimatedTime,
              createdAt: gen.guide.generatedAt,
              modelId: gen.guide.modelId,
              version: gen.guide.guideVersion,
              status: "ready",
              pdfTier: rendered.tier,
              pdfTierNote: rendered.tierNote,
              warnings: gen.warnings,
              storagePath: savedStoragePath,
              sizeBytes,
              pageCount,
              conversationId: parsed.data.conversationId ?? null,
              guideData: cleanGuideData,
            });
        }

        send({
          type: "done",
          guideId,
          title: gen.guide.title,
          downloadUrl,
          pdfTier: rendered.tier,
          pdfTierNote: rendered.tierNote,
          warnings: gen.warnings,
          guide: gen.guide,
          remainingToday: quota.remaining,
          byteLength: pdfBytes.byteLength,
          pageCount,
        });
      } catch (err) {
        await refundGuideQuota(user.id);
        const ce = toCategorisedError(err, "pdf-render");
        console.error("Guide generation error:", ce.referenceId, ce.category, ce.technicalDetail);
        send({
          type: "error",
          code: "GENERATION_FAILED",
          category: ce.category,
          referenceId: ce.referenceId,
          error: ce.userMessage,
        });
      } finally {
        controller.close();
      }
    },
  });

  return new NextResponse(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  });
}
