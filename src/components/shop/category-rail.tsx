"use client";

import { useRef } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Category } from "@/types/domain";
import { CategoryIcon } from "./category-icon";

export function CategoryRail({ categories }: { categories: Category[] }) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollByAmount = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  if (categories.length === 0) return null;

  return (
    <section className="mx-auto max-w-7xl px-4 py-2 sm:px-6">
      <div className="iyu-glass relative flex items-center gap-2 rounded-2xl px-2 py-2.5">
        <button
          type="button"
          onClick={() => scrollByAmount(-280)}
          aria-label="Scroll categories left"
          className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/80 bg-surface/80 text-muted hover:text-text transition-colors"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div
          ref={scrollRef}
          className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto scroll-smooth px-1"
        >
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/categories/${cat.slug}`}
              className="group flex shrink-0 items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-text hover:bg-surface/90 transition-all"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary group-hover:scale-105 transition-transform">
                <CategoryIcon categoryId={cat.id} className="h-4 w-4 text-primary" />
              </span>
              <span className="whitespace-nowrap leading-tight">{cat.name}</span>
            </Link>
          ))}
        </div>

        <button
          type="button"
          onClick={() => scrollByAmount(280)}
          aria-label="Scroll categories right"
          className="hidden sm:flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border/80 bg-surface/80 text-muted hover:text-text transition-colors"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </section>
  );
}
