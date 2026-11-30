import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import type { Metadata } from "next";
import { ArrowRight, Layers } from "lucide-react";
import { getActiveKits } from "@/lib/catalogue/queries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Project Kits",
  description: "Complete, compatibility-checked robotics, IoT, and Arduino starter kits.",
};

async function KitsListContent() {
  await connection();
  const kits = await getActiveKits();

  if (kits.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-10 text-center text-sm text-muted">
        No kits found. Seed the database with <code className="font-mono">supabase/seed.sql</code>.
      </div>
    );
  }

  return (
    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
      {kits.map((kit) => (
        <Card key={kit.id} className="flex flex-col justify-between hover:border-primary/50 transition-colors">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <Badge variant="primary" className="capitalize">
                {kit.level}
              </Badge>
              <Badge variant="accent">Save {Number(kit.discount_percent)}%</Badge>
            </div>
            <CardTitle className="mt-3 flex items-center gap-2">
              <Layers className="h-5 w-5 text-primary" />
              {kit.name}
            </CardTitle>
            <CardDescription>{kit.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-xs text-muted">
              Difficulty: <span className="font-mono text-text">{kit.difficulty}</span> &bull;{" "}
              {kit.kit_items?.length ?? 0} components
            </p>
            <Link href={`/kits/${kit.slug}`} className="block">
              <Button className="w-full" variant="outline">
                Customize &amp; View Kit
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

export default function KitsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-bold">Project Kits</h1>
        <p className="mt-1 text-sm text-muted">
          Bundled hardware kits with swappable parts, bundle discounts, and live compatibility checks.
        </p>
      </div>
      <Suspense fallback={<div className="h-64 rounded-2xl bg-surface animate-pulse" />}>
        <KitsListContent />
      </Suspense>
    </div>
  );
}
