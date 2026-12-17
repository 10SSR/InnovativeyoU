import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  Sparkles,
  ShieldCheck,
  Zap,
  ArrowRight,
  Package,
  Headphones,
  Star,
} from "lucide-react";
import { getCategories, getActiveKits, getFilteredProducts } from "@/lib/catalogue/queries";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NewsletterForm } from "@/components/shop/newsletter-form";
import { HomeHeroClient } from "@/components/shop/home-hero-client";
import { CategoryRail } from "@/components/shop/category-rail";

async function HomeDynamicSections() {
  await connection();
  const [categories, kits, { total: publishedProductsCount }] = await Promise.all([
    getCategories(),
    getActiveKits(),
    getFilteredProducts({ page: 1, pageSize: 1 }),
  ]);

  return (
    <>
      {/* Horizontal Category Rail */}
      <CategoryRail categories={categories} />

      {/* 4-Card Bento Grid matching reference UI */}
      <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left Wide Card: AI Project Assistant */}
          <div className="iyu-glass relative overflow-hidden rounded-3xl p-6 sm:p-7 lg:col-span-5 flex flex-col justify-between min-h-[230px]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/images/ai-chip-bg.jpg"
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 h-full w-3/4 object-cover opacity-55 dark:opacity-35"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-white/90 via-white/75 to-transparent dark:from-surface/95 dark:via-surface/80" />

            <div className="relative z-10 max-w-xs space-y-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                <Sparkles className="h-3.5 w-3.5" />
                AI Project Assistant
              </span>
              <h2 className="font-heading text-2xl font-bold text-slate-900 dark:text-white">
                Plan. Learn. Build.
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed dark:text-slate-300">
                Get expert guidance, find compatible components and troubleshoot your projects with our AI assistant.
              </p>
            </div>

            <div className="relative z-10 mt-5">
              <Link
                href="/assistant"
                className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-slate-800 transition-colors dark:bg-primary dark:text-primary-fg"
              >
                Try AI Assistant
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>

          {/* Middle Stacked Cards: Project Kits + Compatibility Checker */}
          <div className="grid gap-4 lg:col-span-4">
            <Link
              href="/kits"
              className="iyu-glass group flex items-center justify-between gap-4 rounded-3xl p-5 hover:border-primary/40 transition-all"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-300">
                  <Package className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-heading text-base font-bold text-text group-hover:text-primary transition-colors">
                    Project Kits
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    Ready-to-build kits for every skill level.
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:translate-x-0.5 group-hover:text-primary transition-all" />
            </Link>

            <Link
              href="/compatibility"
              className="iyu-glass group flex items-center justify-between gap-4 rounded-3xl p-5 hover:border-primary/40 transition-all"
            >
              <div className="flex items-center gap-3.5">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-sky-500/10 text-sky-600 dark:text-sky-300">
                  <ShieldCheck className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="font-heading text-base font-bold text-text group-hover:text-primary transition-colors">
                    Compatibility Checker
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    Make sure everything works together.
                  </p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-muted group-hover:translate-x-0.5 group-hover:text-primary transition-all" />
            </Link>
          </div>

          {/* Right Dark Indigo Card: Build Smarter with InnovativeyoU */}
          <div className="iyu-bento-dark relative overflow-hidden rounded-3xl p-6 lg:col-span-3 flex flex-col justify-between min-h-[230px]">
            <div className="pointer-events-none absolute -right-10 -bottom-10 h-36 w-36 rounded-full bg-indigo-500/25 blur-2xl" />
            <div className="space-y-2.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-200">
                <Sparkles className="h-3 w-3" />
                New
              </span>
              <h2 className="font-heading text-lg font-bold leading-snug text-white">
                Build Smarter with{" "}
                <span className="text-indigo-300">InnovativeyoU</span>
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                Get project ideas, wiring guidance and code help instantly!
              </p>
            </div>
            <div className="mt-5">
              <Link
                href="/workspace"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
              >
                Explore Now
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Bottom Trust Strip (100% truthful, live Firestore counts) */}
      <section className="mx-auto max-w-7xl px-4 py-3 sm:px-6">
        <div className="iyu-glass grid grid-cols-2 gap-3 rounded-2xl px-4 py-3.5 sm:grid-cols-4">
          <Link href="/categories" className="flex items-center gap-2.5 text-xs hover:text-primary transition-colors">
            <Zap className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="font-semibold text-text">GST-Inclusive Pricing</p>
              <p className="text-[11px] text-muted">Transparent INR prices</p>
            </div>
          </Link>

          <Link href="/compatibility" className="flex items-center gap-2.5 text-xs hover:text-primary transition-colors">
            <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="font-semibold text-text">Compatibility Checked</p>
              <p className="text-[11px] text-muted">Voltage &amp; pinout verified</p>
            </div>
          </Link>

          <Link href="/kits" className="flex items-center gap-2.5 text-xs hover:text-primary transition-colors">
            <Star className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="font-semibold text-text">Live Catalogue</p>
              <p className="text-[11px] text-muted">
                {publishedProductsCount} Components &bull; {kits.length} Kits
              </p>
            </div>
          </Link>

          <Link href="/contact" className="flex items-center gap-2.5 text-xs hover:text-primary transition-colors">
            <Headphones className="h-4 w-4 shrink-0 text-primary" />
            <div>
              <p className="font-semibold text-text">Direct Support</p>
              <p className="text-[11px] text-muted">Project &amp; order help</p>
            </div>
          </Link>
        </div>
      </section>

      {/* Popular Kits */}
      {kits.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Badge variant="accent" className="mb-2">
                Bundle &amp; Save
              </Badge>
              <h2 className="font-heading text-2xl font-bold sm:text-3xl">
                Popular Project Kits
              </h2>
              <p className="mt-1 text-sm text-muted">
                Complete, compatibility-checked kits with swappable parts.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <Link href="/kits/build">
                <Button size="sm">Build Your Own Kit</Button>
              </Link>
              <Link href="/kits" className="text-sm font-medium text-primary hover:underline">
                Explore kits &rarr;
              </Link>
            </div>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {kits.slice(0, 4).map((kit) => (
              <Card key={kit.id} className="flex flex-col justify-between hover:border-primary/50 transition-colors">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="primary" className="capitalize">
                      {kit.level}
                    </Badge>
                    <span className="font-mono text-xs text-accent">
                      Save {Number(kit.discount_percent)}%
                    </span>
                  </div>
                  <CardTitle className="mt-2">{kit.name}</CardTitle>
                  <CardDescription className="line-clamp-3">{kit.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <Link href={`/kits/${kit.slug}`}>
                    <Button variant="outline" size="sm" className="w-full">
                      Customize &amp; View Kit
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}
    </>
  );
}

export default function HomePage() {
  return (
    <div className="iyu-canvas pb-10">
      <HomeHeroClient />

      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-4">
            <div className="h-14 rounded-2xl bg-surface/60 animate-pulse" />
            <div className="h-56 rounded-3xl bg-surface/60 animate-pulse" />
          </div>
        }
      >
        <HomeDynamicSections />
      </Suspense>

      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6">
        <div className="iyu-glass rounded-3xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <h2 className="font-heading text-xl font-bold">
              Stay updated on new components &amp; restocks
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-muted">
              No spam. Only new project kits, restock alerts, and engineering guides.
            </p>
          </div>
          <div className="w-full md:w-auto">
            <NewsletterForm />
          </div>
        </div>
      </section>
    </div>
  );
}
