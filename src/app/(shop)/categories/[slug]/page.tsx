import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { getCategories, getFilteredProducts } from "@/lib/catalogue/queries";
import { CatalogueView } from "@/components/shop/catalogue-view";

async function CategorySlugContent({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    sort?: string;
    inStock?: string;
    voltage?: string;
    iface?: string;
    page?: string;
  }>;
}) {
  await connection();
  const { slug } = await params;
  const sp = await searchParams;

  const [categories, { products, total }] = await Promise.all([
    getCategories(),
    getFilteredProducts({
      categorySlug: slug,
      sort: (sp.sort as "popular" | "price_asc" | "price_desc" | "newest") ?? "popular",
      inStockOnly: sp.inStock === "1",
      voltage: sp.voltage,
      iface: sp.iface,
      page: Number(sp.page || 1),
    }),
  ]);

  const activeCategory = categories.find((c) => c.slug === slug);
  if (categories.length > 0 && !activeCategory) {
    notFound();
  }

  return (
    <CatalogueView
      title={activeCategory?.name ?? slug}
      description={activeCategory?.description}
      categories={categories}
      activeCategorySlug={slug}
      products={products}
      total={total}
      searchParams={sp}
    />
  );
}

export default function CategorySlugPage(props: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    sort?: string;
    inStock?: string;
    voltage?: string;
    iface?: string;
    page?: string;
  }>;
}) {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 h-96 animate-pulse" />}>
      <CategorySlugContent params={props.params} searchParams={props.searchParams} />
    </Suspense>
  );
}
