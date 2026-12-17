import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveKits, getCategories, getFilteredProducts } from "@/lib/catalogue/queries";
import { Hero } from "@/components/home/hero";
import { CategoryStrip } from "@/components/home/category-strip";
import { FeatureCards } from "@/components/home/feature-cards";
import { TrustBar } from "@/components/home/trust-bar";
import { ExploreProducts } from "@/components/home/explore-products";
import { ProjectKitsSection } from "@/components/home/project-kits-section";
import { AiAssistantSection } from "@/components/home/ai-assistant-section";

async function CategoryStripLoader() {
  await connection();
  const categories = await getCategories();
  // Put Project Kits first if present, otherwise preserve Firestore sort_order
  const ordered = [...categories].sort((a, b) => {
    const aIsKit = /kit/i.test(a.slug) || /kit/i.test(a.name);
    const bIsKit = /kit/i.test(b.slug) || /kit/i.test(b.name);
    if (aIsKit && !bIsKit) return -1;
    if (!aIsKit && bIsKit) return 1;
    return (a.sort_order ?? 0) - (b.sort_order ?? 0);
  });
  return <CategoryStrip categories={ordered} />;
}

async function BelowFoldLoader() {
  await connection();
  const [categories, { products }, kits] = await Promise.all([
    getCategories(),
    getFilteredProducts({ page: 1, pageSize: 24 }),
    getActiveKits(),
  ]);

  return (
    <>
      <ExploreProducts products={products} categories={categories} />
      <ProjectKitsSection kits={kits} />
    </>
  );
}

export default function HomePage() {
  return (
    <>
      <section className="iyu-hero" aria-labelledby="hero-title">
        <div className="iyu-wrap">
          <Hero />

          <Suspense
            fallback={
              <div
                className="iyu-cats iyu-glass iyu-skeleton"
                style={{ height: 80 }}
                aria-hidden="true"
              />
            }
          >
            <CategoryStripLoader />
          </Suspense>

          <FeatureCards />
          <TrustBar />
        </div>
      </section>

      <Suspense
        fallback={
          <div className="iyu-wrap" style={{ paddingBottom: 32 }}>
            <div className="iyu-glass iyu-skeleton" style={{ height: 240 }} aria-hidden="true" />
          </div>
        }
      >
        <BelowFoldLoader />
      </Suspense>

      <AiAssistantSection />
    </>
  );
}
