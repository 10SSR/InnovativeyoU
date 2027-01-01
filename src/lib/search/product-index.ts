import type { Product } from "@/types/domain";
import type { SearchIndexItem } from "./engine";

export function buildProductSearchItems(
  products: Product[],
  catById: Map<string, { id: string; name: string; slug: string }>
): SearchIndexItem[] {
  const items: SearchIndexItem[] = [];

  for (const p of products) {
    // Only published, non-placeholder products are indexed for public search.
    if (!p.is_active || p.published === false || p.is_placeholder === true) continue;

    const cat = p.category_id ? catById.get(p.category_id) : undefined;
    const elec = p.product_electrical ?? null;
    const attrs = p.attributes ?? null;
    const mergedTags = Array.from(
      new Set([...(p.tags ?? []), ...(p.search_aliases ?? [])])
    );

    items.push({
      id: `product:${p.id}`,
      entityId: p.id,
      type: "product",
      slug: p.slug,
      name: p.name,
      brand: p.brand,
      sku: p.sku,
      categorySlug: cat?.slug ?? "",
      categoryName: cat?.name ?? "",
      tags: mergedTags,
      tagsText: mergedTags.join(" "),
      shortDescription: p.short_description ?? "",
      pricePaise: p.price_paise,
      mrpPaise: p.mrp_paise,
      priceVerified: p.priceVerified === true,
      gstRate: Number(p.gst_rate ?? 18),
      stockQty: p.stock_qty,
      inStock: p.stock_qty > 0,
      imageUrl: p.product_images?.[0]?.url ?? null,
      ratingAvg: p.rating_avg ?? 0,
      ratingCount: p.rating_count ?? 0,
      popularityScore: p.popularity_score ?? p.stock_qty,
      createdAt: p.created_at ?? "",
      sizeClass: attrs?.size_class ?? undefined,
      projectType: attrs?.project_types?.[0] ?? undefined,
      hasTutorial: attrs?.has_tutorial ?? false,
      componentRole: elec?.component_role ?? null,
      voltageMin: elec?.operating_voltage_min ?? null,
      voltageMax: elec?.operating_voltage_max ?? null,
      logicLevelV: elec?.logic_level_v ?? null,
      interfaces: elec?.interfaces ?? [],
      electricalVerified: elec?.verification_status ?? null,
      weightG: attrs?.weight_g ?? null,
      attributes: attrs,
    });
  }

  return items;
}
