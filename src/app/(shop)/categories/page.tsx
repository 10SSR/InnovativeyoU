import { Suspense } from "react";
import { connection } from "next/server";
import type { Metadata } from "next";
import { getCategories, getFilteredProducts } from "@/lib/catalogue/queries";
import { CatalogueView } from "@/components/shop/catalogue-view";

export const metadata: Metadata = {
  title: "All Components",
  description: "Browse microcontrollers, sensors, motors, drivers, batteries, and prototyping tools.",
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
      title="All Components"
      description="Explore electronics, robotics, IoT, and drone hardware with verified specs."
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
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10 h-96 animate-pulse" />}>
      <CategoriesContent searchParams={props.searchParams} />
    </Suspense>
  );
}
