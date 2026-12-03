import "server-only";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { evaluateCompatibility } from "@/lib/compat/engine";
import { invalidateSearchIndexCache } from "@/lib/search/index-builder";
import type { Kit, KitAvailability, KitItem, Product } from "@/types/domain";
import { checkIpAndNaming } from "./ip-guard";
import { evaluateKitCompliance } from "./compliance";

export async function getAdminIpBlocklist(): Promise<string[]> {
  if (!isFirebaseAdminConfigured()) return [];
  try {
    const doc = await getAdminDb().collection("site_config").doc("ip_blocklist").get();
    const data = doc.data() as { terms?: string[] } | undefined;
    return Array.isArray(data?.terms) ? data.terms : [];
  } catch {
    return [];
  }
}

export function computeKitDerivedFields(
  kit: Partial<Kit> & { items?: Omit<KitItem, "products">[] },
  prodById: Map<string, Product>,
  extraIpBlocklist: string[] = []
) {
  const kitItems = kit.items ?? kit.kit_items ?? [];
  const resolvedProducts: Product[] = [];

  let separatePaise = 0;
  let weightG = 0;
  let allPartsHaveWeight = kitItems.length > 0;
  let allRequiredBuyable = kitItems.length > 0;
  let somePartsInStock = false;
  let hasPlaceholderPart = false;
  const missingItems: string[] = [];

  for (const ki of kitItems) {
    const prod = prodById.get(ki.product_id);
    if (!prod) {
      allPartsHaveWeight = false;
      if (!ki.is_optional) {
        allRequiredBuyable = false;
        hasPlaceholderPart = true;
        missingItems.push(ki.product_id);
      }
      continue;
    }

    resolvedProducts.push(prod);

    const isPlaceholder =
      Boolean(prod.is_placeholder) ||
      prod.availability === "coming_soon" ||
      !Number.isFinite(prod.price_paise) ||
      prod.price_paise <= 0;

    if (isPlaceholder) {
      if (!ki.is_optional) {
        hasPlaceholderPart = true;
        allRequiredBuyable = false;
        missingItems.push(prod.name);
      }
    } else {
      separatePaise += prod.price_paise * ki.quantity;
      if (prod.stock_qty >= ki.quantity) {
        somePartsInStock = true;
      } else if (!ki.is_optional) {
        allRequiredBuyable = false;
        missingItems.push(prod.name);
      }
    }

    const w = prod.attributes?.weight_g;
    if (typeof w === "number" && w > 0 && prod.attributes?.verification_status === "verified") {
      weightG += w * ki.quantity;
    } else {
      allPartsHaveWeight = false;
    }
  }

  let availability: KitAvailability = "coming_soon";
  if (allRequiredBuyable && !hasPlaceholderPart) {
    availability = "in_stock";
  } else if (!hasPlaceholderPart && somePartsInStock) {
    availability = "partial";
  } else {
    availability = "coming_soon";
  }

  const discount = Number(kit.bundleDiscountPercent ?? kit.discount_percent ?? 0);
  const computedPricePaise = hasPlaceholderPart ? 0 : Math.round(separatePaise * (1 - discount / 100));
  const weightVerified = Boolean(kit.weightVerified) || (allPartsHaveWeight && weightG > 0);
  const computedWeightG = kit.totalWeightG ?? (weightG > 0 ? weightG : null);

  // Compatibility check
  const compatReport = evaluateCompatibility(
    resolvedProducts.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      quantity: kitItems.find((ki) => ki.product_id === p.id)?.quantity ?? 1,
      electrical: p.product_electrical ?? null,
    }))
  );
  const compatibilityStatus = compatReport.overallVerdict;
  const compatibilityNotes = compatReport.checks
    .filter((c) => c.verdict !== "verified")
    .map((c) => `${c.title}: ${c.reason}`);

  // IP & naming guard
  const ipCheck = checkIpAndNaming(
    {
      name: kit.name,
      slug: kit.slug,
      family: kit.family ?? kit.familySlug,
      description: kit.description,
      tags: kit.tags,
    },
    extraIpBlocklist
  );

  // Compliance evaluation
  const compliance = evaluateKitCompliance(kit, resolvedProducts);

  // Determine whether kit can remain published
  const hasBlockingIssues =
    !ipCheck.passed || !compliance.canPublish || compatibilityStatus === "incompatible";

  return {
    computed_separate_paise: hasPlaceholderPart ? 0 : separatePaise,
    computed_price_paise: computedPricePaise,
    computed_weight_g: computedWeightG ?? 0,
    totalWeightG: computedWeightG,
    weightVerified,
    availability,
    in_stock: availability === "in_stock",
    missing_items: missingItems,
    compatibilityStatus,
    compatibilityNotes,
    ipCheck,
    complianceStatus: compliance.complianceStatus,
    complianceFlags: compliance.flags,
    complianceBlockingReasons: compliance.blockingReasons,
    hasBlockingIssues,
  };
}

export async function recomputeAndSaveKit(kitId: string): Promise<void> {
  if (!isFirebaseAdminConfigured()) return;
  const db = getAdminDb();
  const [kitDoc, prodSnap, extraIp] = await Promise.all([
    db.collection("kits").doc(kitId).get(),
    db.collection("products").get(),
    getAdminIpBlocklist(),
  ]);
  if (!kitDoc.exists) return;

  const prodById = new Map<string, Product>(
    prodSnap.docs.map((d) => [d.id, { ...(d.data() as Product), id: d.id }])
  );
  const raw = kitDoc.data() as Kit & { items?: Omit<KitItem, "products">[] };
  const derived = computeKitDerivedFields(raw, prodById, extraIp);

  const nextStatus =
    derived.hasBlockingIssues && raw.status === "published" ? "draft" : raw.status ?? "draft";

  await kitDoc.ref.update({
    computed_separate_paise: derived.computed_separate_paise,
    computed_price_paise: derived.computed_price_paise,
    computed_weight_g: derived.computed_weight_g,
    totalWeightG: derived.totalWeightG,
    weightVerified: derived.weightVerified,
    availability: derived.availability,
    in_stock: derived.in_stock,
    missing_items: derived.missing_items,
    compatibilityStatus: derived.compatibilityStatus,
    compatibilityNotes: derived.compatibilityNotes,
    ipCheck: derived.ipCheck,
    complianceStatus: derived.complianceStatus,
    complianceFlags: derived.complianceFlags,
    status: nextStatus,
    updatedAt: new Date().toISOString(),
  });

  invalidateSearchIndexCache();
}

export async function recomputeKitsUsingProduct(productId: string): Promise<number> {
  if (!isFirebaseAdminConfigured()) return 0;
  const db = getAdminDb();
  const [kitSnap, prodSnap, extraIp] = await Promise.all([
    db.collection("kits").get(),
    db.collection("products").get(),
    getAdminIpBlocklist(),
  ]);

  const prodById = new Map<string, Product>(
    prodSnap.docs.map((d) => [d.id, { ...(d.data() as Product), id: d.id }])
  );

  let updatedCount = 0;
  const batch = db.batch();

  for (const kDoc of kitSnap.docs) {
    const raw = kDoc.data() as Kit & { items?: Omit<KitItem, "products">[] };
    const kitItems = raw.items ?? raw.kit_items ?? [];
    if (!kitItems.some((ki) => ki.product_id === productId)) continue;

    const derived = computeKitDerivedFields(raw, prodById, extraIp);
    const nextStatus =
      derived.hasBlockingIssues && raw.status === "published" ? "draft" : raw.status ?? "draft";

    batch.update(kDoc.ref, {
      computed_separate_paise: derived.computed_separate_paise,
      computed_price_paise: derived.computed_price_paise,
      computed_weight_g: derived.computed_weight_g,
      totalWeightG: derived.totalWeightG,
      weightVerified: derived.weightVerified,
      availability: derived.availability,
      in_stock: derived.in_stock,
      missing_items: derived.missing_items,
      compatibilityStatus: derived.compatibilityStatus,
      compatibilityNotes: derived.compatibilityNotes,
      ipCheck: derived.ipCheck,
      complianceStatus: derived.complianceStatus,
      complianceFlags: derived.complianceFlags,
      status: nextStatus,
      updatedAt: new Date().toISOString(),
    });
    updatedCount++;
  }

  if (updatedCount > 0) {
    await batch.commit();
    invalidateSearchIndexCache();
  }
  return updatedCount;
}
