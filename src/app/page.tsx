import { Suspense } from "react";
import { connection } from "next/server";
import { getActiveKits, getCategories, getFilteredProducts } from "@/lib/catalogue/queries";
import { Hero } from "@/components/home/hero";
import { CategoryStrip } from "@/components/home/category-strip";
import { FeatureCards, MeetIuCard } from "@/components/home/feature-cards";
import { TrustBar } from "@/components/home/trust-bar";
import { ExploreProducts } from "@/components/home/explore-products";
import { ProjectKitsSection } from "@/components/home/project-kits-section";
import { AiAssistantSection } from "@/components/home/ai-assistant-section";
import { CommunityJoinCard } from "@/components/home/community-join-card";
import { ResponsiveHome } from "@/components/home/responsive-home";

async function CategoryStripLoader() {
  await connection();
  const categories = await getCategories();
  const ordered = [...categories].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
  return <CategoryStrip categories={ordered} />;
}

async function DesktopFeaturedSplitLoader() {
  await connection();
  const [categories, { products }, kits] = await Promise.all([
    getCategories(),
    getFilteredProducts({ page: 1, pageSize: 12 }),
    getActiveKits(),
  ]);

  return (
    <>
      <div className="iyu-wrap">
        <div className="iyu-home-split">
          <ExploreProducts products={products} categories={categories} compact />
          <MeetIuCard />
        </div>
        <TrustBar />
      </div>
      <ProjectKitsSection kits={kits} />
      <CommunityJoinCard />
    </>
  );
}

async function MobileBelowFoldLoader() {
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
  const desktopView = (
    <>
      <section className="iyu-hero" aria-labelledby="hero-title">
        <Hero variant="desktop" />
        <div className="iyu-wrap">
          <Suspense
            fallback={
              <div
                className="iyu-skeleton"
                style={{ height: 74, marginTop: 14, borderRadius: 20 }}
              />
            }
          >
            <CategoryStripLoader />
          </Suspense>
        </div>
      </section>

      <Suspense
        fallback={
          <div className="iyu-wrap" style={{ marginTop: 24 }}>
            <div className="iyu-skeleton" style={{ height: 320, borderRadius: 24 }} />
          </div>
        }
      >
        <DesktopFeaturedSplitLoader />
      </Suspense>
    </>
  );

  const mobileView = (
    <>
      <section className="iyu-hero" aria-labelledby="hero-title">
        <div className="iyu-wrap">
          <Hero variant="mobile" />

          <Suspense
            fallback={
              <div
                className="iyu-skeleton"
                style={{ height: 74, marginTop: 14, borderRadius: 20 }}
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
          <div className="iyu-wrap" style={{ marginTop: 24 }}>
            <div className="iyu-skeleton" style={{ height: 320, borderRadius: 24 }} />
          </div>
        }
      >
        <MobileBelowFoldLoader />
      </Suspense>

      <AiAssistantSection />
      <CommunityJoinCard />
    </>
  );

  return <ResponsiveHome desktop={desktopView} mobile={mobileView} />;
}
