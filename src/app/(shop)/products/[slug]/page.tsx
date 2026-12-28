import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getProductBySlug } from "@/lib/catalogue/queries";
import { isEffectiveShopLive } from "@/lib/shop-mode.server";
import { ProductDetailClient } from "@/components/shop/product-detail-client";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { product } = await getProductBySlug(slug);
  if (!product) return { title: "Product Not Found" };
  return {
    title: product.name,
    description: product.short_description,
  };
}

async function ProductContent({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const { product, relations, usedInKits, reviews } = await getProductBySlug(slug);
  if (!product) notFound();

  const isLive = await isEffectiveShopLive();
  const jsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    sku: product.sku,
    description: product.short_description,
    brand: { "@type": "Brand", name: product.brand },
    ...(isLive && product.price_paise > 0
      ? {
          offers: {
            "@type": "Offer",
            priceCurrency: "INR",
            price: (product.price_paise / 100).toFixed(2),
            availability:
              product.stock_qty > 0
                ? "https://schema.org/InStock"
                : "https://schema.org/OutOfStock",
          },
        }
      : {}),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <ProductDetailClient
        product={product}
        relations={relations}
        usedInKits={usedInKits}
        initialReviews={reviews}
      />
    </>
  );
}

export default function ProductPage(props: { params: Promise<{ slug: string }> }) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <ProductContent params={props.params} />
      </Suspense>
    </div>
  );
}
