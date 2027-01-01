import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getCategories, getFilteredProducts } from "@/lib/catalogue/queries";
import { CatalogueView } from "@/components/shop/catalogue-view";

export const metadata: Metadata = {
  title: "Component Categories",
  description: "Browse electronics, robotics, IoT, and prototyping hardware organized by category.",
};

async function CategoriesContent({
  searchParams,
}: {
  searchParams: Promise<{
    sort?: string;
    inStock?: string;
    voltage?: string;
    iface?: string;
    page?: string;
  }>;
}) {
  await connection();
  const sp = await searchParams;
  const [categories, { products, total }] = await Promise.all([
    getCategories(),
    getFilteredProducts({
      sort: (sp.sort as "popular" | "price_asc" | "price_desc" | "newest") ?? "popular",
      inStockOnly: sp.inStock === "1",
      voltage: sp.voltage,
      iface: sp.iface,
      page: Number(sp.page || 1),
    }),
  ]);

  return (
    <CatalogueView
      title="Component Categories"
      description="Browse electronics, robotics, IoT, and drone hardware organized by category."
      categories={categories}
      products={products}
      total={total}
      searchParams={sp}
    />
  );
}

export default function CategoriesPage(props: {
  searchParams: Promise<{
    sort?: string;
    inStock?: string;
    voltage?: string;
    iface?: string;
    page?: string;
  }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-6">
          <div className="h-24 rounded-2xl border border-border bg-surface animate-pulse" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-72 rounded-2xl border border-border bg-surface animate-pulse"
              />
            ))}
          </div>
        </div>
      }
    >
      <CategoriesContent searchParams={props.searchParams} />
    </Suspense>
  );
}
