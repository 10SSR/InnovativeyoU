"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { Category, Product } from "@/types/domain";
import { ProductCard } from "@/components/shop/product-card";

type SortTab = "featured" | "new";

export function ExploreProducts({
  products,
  categories,
  compact = false,
  shopLive = false,
}: {
  products: Product[];
  categories: Category[];
  compact?: boolean;
  shopLive?: boolean;
}) {
  const [activeTab, setActiveTab] = useState<SortTab>("featured");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");

  const visibleCategories = useMemo(
    () =>
      categories.filter((cat) =>
        products.some((p) => p.category_id === cat.id || p.categories?.slug === cat.slug)
      ),
    [categories, products]
  );

  const filtered = useMemo(() => {
    let list = products;
    if (selectedCategory !== "all") {
      list = list.filter(
        (p) => p.category_id === selectedCategory || p.categories?.slug === selectedCategory
      );
    }
    if (activeTab === "new") {
      list = [...list].sort((a, b) =>
        (b.created_at || "").localeCompare(a.created_at || "")
      );
    }
    return list.slice(0, compact ? 4 : 8);
  }, [products, selectedCategory, activeTab, compact]);

  if (compact) {
    return (
      <section
        className="iyu-card iyu-glass iyu-featured-card"
        aria-labelledby="explore-products-title"
        data-testid="section-explore-products"
      >
        <div className="iyu-featured-card__head">
          <h2 className="iyu-featured-card__title" id="explore-products-title">
            Featured Products
          </h2>
          <Link href="/shop" className="iyu-featured-card__link">
            View All Products
            <svg width="15" height="15" aria-hidden="true">
              <use href="#i-arrow" />
            </svg>
          </Link>
        </div>
        {filtered.length === 0 ? (
          <div className="iyu-empty">
            <p style={{ margin: "0 0 12px" }}>Browse our hardware catalogue.</p>
            <Link href="/shop" className="iyu-btn iyu-btn--primary iyu-btn--sm">
              Browse Full Catalogue
            </Link>
          </div>
        ) : (
          <div className="iyu-featured-card__grid">
            {filtered.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      className="iyu-section"
      aria-labelledby="explore-products-title"
      data-testid="section-explore-products"
    >
      <div className="iyu-wrap">
        <div className="iyu-section__head">
          <div>
            <span className="iyu-eyebrow">Hardware Catalogue</span>
            <h2 className="iyu-section__title" id="explore-products-title">
              Explore Our Products
            </h2>
            <p className="iyu-section__sub">
              {shopLive
                ? "Microcontrollers, sensors, drivers, and modules ready to ship."
                : "Browse microcontrollers, sensors, drivers, and modules — save parts to your list."}
            </p>
          </div>

          <div className="iyu-section__controls">
            <div className="iyu-seg" role="tablist" aria-label="Product view">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "featured"}
                className={`iyu-seg__btn${activeTab === "featured" ? " is-active" : ""}`}
                onClick={() => setActiveTab("featured")}
              >
                Featured
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "new"}
                className={`iyu-seg__btn${activeTab === "new" ? " is-active" : ""}`}
                onClick={() => setActiveTab("new")}
              >
                New Arrivals
              </button>
            </div>
            <Link href="/shop" className="iyu-btn iyu-btn--glass iyu-btn--sm">
              View All
              <svg width="16" height="16" aria-hidden="true">
                <use href="#i-arrow" />
              </svg>
            </Link>
          </div>
        </div>

        {visibleCategories.length > 0 && (
          <div className="iyu-filter-pills" role="group" aria-label="Filter by category">
            <button
              type="button"
              className={`iyu-filter-pill${selectedCategory === "all" ? " is-active" : ""}`}
              onClick={() => setSelectedCategory("all")}
            >
              All
            </button>
            {visibleCategories.slice(0, 7).map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`iyu-filter-pill${selectedCategory === cat.id ? " is-active" : ""}`}
                onClick={() => setSelectedCategory(cat.id)}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}

        {filtered.length === 0 ? (
          <div className="iyu-glass iyu-empty" style={{ borderRadius: "var(--iyu-r-lg)" }}>
            <p style={{ margin: "0 0 12px" }}>No products match this filter yet.</p>
            <Link href="/shop" className="iyu-btn iyu-btn--primary iyu-btn--sm">
              Browse Full Catalogue
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {filtered.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
