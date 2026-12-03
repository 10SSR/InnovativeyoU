import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  Sparkles,
  Cpu,
  ShieldCheck,
  Zap,
  ReceiptIndianRupee,
  ArrowRight,
  Layers,
  Wrench,
  Search,
} from "lucide-react";
import { getCategories, getActiveKits } from "@/lib/catalogue/queries";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NewsletterForm } from "@/components/shop/newsletter-form";
import { HomeSearchBar } from "@/components/shop/home-search-bar";

async function HomeDynamicSections() {
  await connection();
  const [categories, kits] = await Promise.all([getCategories(), getActiveKits()]);

  return (
    <>
      {/* Featured Categories */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="font-heading text-2xl font-bold sm:text-3xl">
              Shop by Component Category
            </h2>
            <p className="mt-1 text-sm text-muted">
              Curated electronics, robotics, drone, and prototyping hardware.
            </p>
          </div>
          <Link href="/categories" className="text-sm font-medium text-primary hover:underline">
            View all &rarr;
          </Link>
        </div>

        {categories.length === 0 ? (
          <div className="mt-6 rounded-2xl border border-border bg-surface p-8 text-center">
            <p className="text-sm text-muted">
              Connect Supabase and run <code className="font-mono text-text">supabase/seed.sql</code>{" "}
              to populate the 11 categories and 40 starter components.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/categories/${cat.slug}`}
                className="group flex items-start gap-3 rounded-2xl border border-border bg-surface p-4 transition-all hover:border-primary/50 hover:bg-surface-2"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-primary/30 bg-primary/10 text-primary">
                  <Layers className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-heading text-sm font-semibold text-text group-hover:text-primary transition-colors">
                    {cat.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted line-clamp-2">{cat.description}</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Popular Kits */}
      <section className="border-y border-border bg-surface/50 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 space-y-10">
          <div>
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

            {kits.length === 0 ? (
              <div className="mt-6 rounded-2xl border border-border bg-surface p-8 text-center text-sm text-muted">
                Seed kits with <code className="font-mono">npm run seed:kits</code> to display bundles here.
              </div>
            ) : (
              <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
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
            )}
          </div>

          {kits.some((k) => k.level === "beginner") && (
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-heading text-xl font-bold">Kits for Kids &amp; Beginners</h3>
                <Link href="/kits" className="text-xs font-medium text-primary hover:underline">
                  All beginner kits &rarr;
                </Link>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {kits
                  .filter((k) => k.level === "beginner")
                  .slice(0, 4)
                  .map((kit) => (
                    <Card key={kit.id} className="flex flex-col justify-between hover:border-primary/50 transition-colors">
                      <CardHeader>
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="success">
                            {kit.ageRange ? `Ages ${kit.ageRange}` : "Beginner"}
                          </Badge>
                          {kit.solderingRequired === false && (
                            <span className="text-[11px] text-muted">No solder</span>
                          )}
                        </div>
                        <CardTitle className="mt-2 text-base">{kit.name}</CardTitle>
                        <CardDescription className="line-clamp-2 text-xs">{kit.description}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <Link href={`/kits/${kit.slug}`}>
                          <Button variant="outline" size="sm" className="w-full">
                            View Kit
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            </div>
          )}

          {kits.some((k) => k.projectType === "drone") && (
            <div>
              <div className="mb-4 flex items-center justify-between">
                <h3 className="font-heading text-xl font-bold">Drone Kits</h3>
                <Link href="/search?q=drone" className="text-xs font-medium text-primary hover:underline">
                  All drone kits &amp; parts &rarr;
                </Link>
              </div>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {kits
                  .filter((k) => k.projectType === "drone")
                  .slice(0, 3)
                  .map((kit) => (
                    <Card key={kit.id} className="flex flex-col justify-between hover:border-primary/50 transition-colors">
                      <CardHeader>
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant="accent" className="capitalize">
                            {kit.sizeClass ?? "drone"}
                          </Badge>
                          <span className="font-mono text-xs text-muted capitalize">{kit.level}</span>
                        </div>
                        <CardTitle className="mt-2 text-base">{kit.name}</CardTitle>
                        <CardDescription className="line-clamp-2 text-xs">{kit.description}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        <Link href={`/kits/${kit.slug}`}>
                          <Button variant="outline" size="sm" className="w-full">
                            View Drone Kit
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      </CardContent>
                    </Card>
                  ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </>
  );
}

export default function HomePage() {
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border bg-bg py-16 sm:py-24">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(34,211,238,0.12),transparent_60%)]" />
        <div className="relative mx-auto max-w-5xl px-4 text-center sm:px-6">
          <Badge variant="ai" className="mb-4">
            <Sparkles className="h-3.5 w-3.5" />
            Built for Indian Makers, Students &amp; Robotics Teams
          </Badge>
          <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-6xl">
            Idea to working prototype
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-muted sm:text-lg">
            Find it, check it, buy it, build it. Shop verified electronics components, run
            deterministic compatibility checks, plan in your workspace, and build with Gemini AI.
          </p>

          <div className="mx-auto mt-8 max-w-2xl">
            <HomeSearchBar />
            <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
              <span>Try:</span>
              {[
                "arduno uno",
                "ultrasonic distance sensor",
                "motor for small robot",
                "ESP32 Wi-Fi board",
              ].map((sample) => (
                <Link
                  key={sample}
                  href={`/search?q=${encodeURIComponent(sample)}`}
                  className="rounded-full border border-border bg-surface px-3 py-1 hover:border-primary hover:text-primary transition-colors"
                >
                  <Search className="mr-1 inline h-3 w-3" />
                  {sample}
                </Link>
              ))}
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link href="/categories">
              <Button size="lg">
                Browse Store
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/compatibility">
              <Button size="lg" variant="outline">
                <Cpu className="h-4 w-4 text-primary" />
                Compatibility Checker
              </Button>
            </Link>
            <Link href="/assistant">
              <Button size="lg" variant="ai">
                <Sparkles className="h-4 w-4" />
                Ask InnovativeyoU AI
              </Button>
            </Link>
          </div>
        </div>
      </section>

      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 space-y-6">
            <div className="h-8 w-64 rounded-xl bg-surface animate-pulse" />
            <div className="grid gap-4 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-28 rounded-2xl bg-surface animate-pulse" />
              ))}
            </div>
          </div>
        }
      >
        <HomeDynamicSections />
      </Suspense>

      {/* Ask AI CTA */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="rounded-3xl border border-ai/40 bg-gradient-to-br from-surface via-surface to-ai/10 p-8 sm:p-12 glow-ai">
          <div className="grid items-center gap-8 lg:grid-cols-2">
            <div className="space-y-4">
              <Badge variant="ai">
                <Sparkles className="h-3.5 w-3.5" />
                Grounded in Real Catalogue Data
              </Badge>
              <h2 className="font-heading text-3xl font-bold">
                Ask InnovativeyoU AI before you wire or buy
              </h2>
              <p className="text-sm text-muted leading-relaxed">
                Get complete project BOMs with live INR pricing, pin-by-pin wiring tables,
                Arduino/ESP32 starter code, and safety warnings for LiPo batteries, stall currents,
                and 3.3V/5V logic mismatches.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/assistant">
                  <Button variant="ai">
                    Open AI Workbench
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/workspace">
                  <Button variant="outline">
                    <Wrench className="h-4 w-4" />
                    Open Project Workspace
                  </Button>
                </Link>
              </div>
            </div>
            <div className="rounded-2xl border border-border bg-bg p-5 font-mono text-xs space-y-2">
              <p className="text-muted">{`// Example prompt`}</p>
              <p className="text-primary">
                &quot;I want to build an obstacle-avoiding robot with ESP32 under ₹2,000. Which
                motor driver and sensors work safely with 3.3V logic?&quot;
              </p>
              <div className="border-t border-border pt-2 text-muted space-y-1">
                <p className="text-success">&#10003; Recommends TB6612FNG (2.7–5.5V logic)</p>
                <p className="text-warning">&#9888; Flags HC-SR04 5V Echo &rarr; suggests 4-Ch Level Shifter</p>
                <p className="text-text">&#9745; Adds real catalogue cards &amp; wiring pin table</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Badges */}
      <section className="border-t border-border bg-surface/40 py-12">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
          {[
            {
              icon: ShieldCheck,
              title: "Honest Spec Verification",
              desc: "Every electrical spec is marked Verified or Unverified—never guessed.",
            },
            {
              icon: Cpu,
              title: "Rule-Engine Safety",
              desc: "Deterministic checks catch voltage, logic-level, and stall-current issues.",
            },
            {
              icon: ReceiptIndianRupee,
              title: "INR & GST Invoices",
              desc: "Transparent Indian pricing with downloadable GST-ready PDF invoices.",
            },
            {
              icon: Zap,
              title: "Razorpay Secure Checkout",
              desc: "UPI, cards, netbanking & wallets with server-verified webhooks.",
            },
          ].map((item) => (
            <div key={item.title} className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface text-primary">
                <item.icon className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-heading text-sm font-semibold">{item.title}</h3>
                <p className="mt-1 text-xs text-muted">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Newsletter */}
      <section className="border-t border-border py-12">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-6 px-4 sm:flex-row sm:px-6">
          <div>
            <h2 className="font-heading text-xl font-bold">Get new kits &amp; wiring guides</h2>
            <p className="text-sm text-muted">
              No spam—just practical electronics tutorials and stock restock alerts.
            </p>
          </div>
          <NewsletterForm />
        </div>
      </section>
    </div>
  );
}
