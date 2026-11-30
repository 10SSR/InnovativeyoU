import Link from "next/link";
import type { Category, Product } from "@/types/domain";
import { ProductCard } from "./product-card";
import { Button } from "@/components/ui/button";

export function CatalogueView({
  title,
  description,
  categories,
  activeCategorySlug,
  products,
  total,
  searchParams,
}: {
  title: string;
  description?: string | null;
  categories: Category[];
  activeCategorySlug?: string;
  products: Product[];
  total: number;
  searchParams: {
    sort?: string;
    inStock?: string;
    voltage?: string;
    iface?: string;
    page?: string;
  };
}) {
  const page = Math.max(1, Number(searchParams.page || 1));
  const totalPages = Math.max(1, Math.ceil(total / 12));

  const buildUrl = (overrides: Record<string, string | undefined>) => {
    const base = activeCategorySlug ? `/categories/${activeCategorySlug}` : "/categories";
    const sp = new URLSearchParams();
    const merged = {
      sort: searchParams.sort,
      inStock: searchParams.inStock,
      voltage: searchParams.voltage,
      iface: searchParams.iface,
      page: String(page),
      ...overrides,
    };
    Object.entries(merged).forEach(([k, v]) => {
      if (v) sp.set(k, v);
    });
    const qs = sp.toString();
    return qs ? `${base}?${qs}` : base;
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>

      <div className="grid gap-8 lg:grid-cols-[260px_1fr]">
        {/* Sidebar Filters */}
        <aside className="space-y-6 rounded-2xl border border-border bg-surface p-5 h-fit">
          <div>
            <h2 className="font-heading text-sm font-semibold">Categories</h2>
            <ul className="mt-2.5 space-y-1 text-sm">
              <li>
                <Link
                  href="/categories"
                  className={`block rounded-lg px-2.5 py-1.5 ${
                    !activeCategorySlug
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-muted hover:text-text"
                  }`}
                >
                  All Components
                </Link>
              </li>
              {categories.map((cat) => (
                <li key={cat.id}>
                  <Link
                    href={`/categories/${cat.slug}`}
                    className={`block rounded-lg px-2.5 py-1.5 ${
                      activeCategorySlug === cat.slug
                        ? "bg-primary/10 text-primary font-medium"
                        : "text-muted hover:text-text"
                    }`}
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-t border-border pt-4">
            <h2 className="font-heading text-sm font-semibold">Availability</h2>
            <div className="mt-2 flex gap-2">
              <Link href={buildUrl({ inStock: searchParams.inStock === "1" ? undefined : "1", page: "1" })}>
                <Button
                  size="sm"
                  variant={searchParams.inStock === "1" ? "primary" : "outline"}
                >
                  In Stock Only
                </Button>
              </Link>
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h2 className="font-heading text-sm font-semibold">Logic / Voltage</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {["3.3", "5", "12"].map((v) => (
                <Link
                  key={v}
                  href={buildUrl({
                    voltage: searchParams.voltage === v ? undefined : v,
                    page: "1",
                  })}
                >
                  <Button
                    size="sm"
                    variant={searchParams.voltage === v ? "primary" : "outline"}
                  >
                    {v}V
                  </Button>
                </Link>
              ))}
            </div>
          </div>

          <div className="border-t border-border pt-4">
            <h2 className="font-heading text-sm font-semibold">Interface</h2>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {["I2C", "SPI", "UART", "PWM", "WIFI"].map((iface) => (
                <Link
                  key={iface}
                  href={buildUrl({
                    iface: searchParams.iface === iface ? undefined : iface,
                    page: "1",
                  })}
                >
                  <Button
                    size="sm"
                    variant={searchParams.iface === iface ? "primary" : "outline"}
                  >
                    {iface}
                  </Button>
                </Link>
              ))}
            </div>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
            <span className="text-muted">
              Showing <strong className="text-text">{products.length}</strong> of{" "}
              <strong className="text-text">{total}</strong> components
            </span>
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted">Sort:</span>
              {[
                { key: "popular", label: "Popular" },
                { key: "price_asc", label: "Price: Low-High" },
                { key: "price_desc", label: "Price: High-Low" },
                { key: "newest", label: "Newest" },
              ].map((s) => (
                <Link key={s.key} href={buildUrl({ sort: s.key, page: "1" })}>
                  <Button
                    size="sm"
                    variant={(searchParams.sort ?? "popular") === s.key ? "secondary" : "ghost"}
                  >
                    {s.label}
                  </Button>
                </Link>
              ))}
            </div>
          </div>

          {products.length === 0 ? (
            <div className="rounded-2xl border border-border bg-surface p-12 text-center">
              <p className="font-heading text-lg font-semibold">No matching components</p>
              <p className="mt-1 text-sm text-muted">
                Try clearing filters or use Smart Search to describe what you need.
              </p>
              <div className="mt-4 flex justify-center gap-3">
                <Link href={activeCategorySlug ? `/categories/${activeCategorySlug}` : "/categories"}>
                  <Button variant="outline">Clear Filters</Button>
                </Link>
                <Link href="/search">
                  <Button>Smart Search</Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              {page > 1 && (
                <Link href={buildUrl({ page: String(page - 1) })}>
                  <Button variant="outline" size="sm">
                    Previous
                  </Button>
                </Link>
              )}
              <span className="text-xs text-muted px-2">
                Page {page} of {totalPages}
              </span>
              {page < totalPages && (
                <Link href={buildUrl({ page: String(page + 1) })}>
                  <Button variant="outline" size="sm">
                    Next
                  </Button>
                </Link>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
