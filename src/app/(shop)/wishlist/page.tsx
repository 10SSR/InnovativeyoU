"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Heart } from "lucide-react";
import type { Product } from "@/types/domain";
import { ProductCard } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";

export default function WishlistPage() {
  const isShopLive = useIsShopLive();
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(true);

  useEffect(() => {
    if (!isShopLive) {
      router.replace("/parts-list");
      return;
    }
    fetch("/api/wishlist")
      .then(async (res) => {
        if (res.status === 401) {
          setSignedIn(false);
          return;
        }
        const data = await res.json();
        const items = ((data.items ?? []) as { products: Product | null }[])
          .map((i) => i.products)
          .filter((p): p is Product => Boolean(p));
        setProducts(items);
      })
      .finally(() => setLoading(false));
  }, [isShopLive, router]);

  if (!isShopLive) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <Heart className="h-10 w-10 text-muted/50 mb-3" />
        <h1 className="font-heading text-2xl font-bold">Wishlist is coming soon</h1>
        <p className="mt-1 text-sm text-muted">
          Use My parts list to save components and specs while the shop is coming soon.
        </p>
        <Link href="/parts-list" className="mt-5">
          <Button>Open My parts list</Button>
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="h-64 rounded-2xl bg-surface animate-pulse" />
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-md flex-col items-center justify-center px-4 text-center">
        <Heart className="h-10 w-10 text-muted/50 mb-3" />
        <h1 className="font-heading text-2xl font-bold">Sign in for Wishlist</h1>
        <p className="mt-1 text-sm text-muted">
          Save components you plan to use in upcoming builds.
        </p>
        <Link href="/sign-in?next=/wishlist" className="mt-5">
          <Button>Sign In</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-6">
      <h1 className="font-heading text-3xl font-bold">Your Wishlist</h1>
      {products.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-10 text-center">
          <p className="text-sm text-muted">No saved items yet.</p>
          <Link href="/categories" className="mt-4 inline-block">
            <Button size="sm">Browse Components</Button>
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}
