import { Suspense } from "react";
import { connection } from "next/server";
import { getCategories } from "@/lib/catalogue/queries";
import { Hero } from "@/components/home/hero";
import { CategoryStrip } from "@/components/home/category-strip";
import { FeatureCards } from "@/components/home/feature-cards";
import { TrustBar } from "@/components/home/trust-bar";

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

export default function HomePage() {
  return (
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
  );
}
