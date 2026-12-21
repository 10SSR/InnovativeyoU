"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Category } from "@/types/domain";

function getCategorySymbolId(slug: string): string {
  const s = slug.toLowerCase();
  if (s.includes("kit")) return "#i-cube";
  if (s.includes("micro") || s.includes("board") || s.includes("esp") || s.includes("arduino")) return "#i-chip";
  if (s.includes("sensor") || s.includes("module")) return "#i-sensor";
  if (s.includes("motor") || s.includes("actuator") || s.includes("driver")) return "#i-motor";
  if (s.includes("robot")) return "#i-robot";
  if (s.includes("drone") || s.includes("uav")) return "#i-drone";
  if (s.includes("tool") || s.includes("accessor")) return "#i-wrench";
  return "#i-cube";
}

const FALLBACK_CATEGORIES: Category[] = [
  { id: "fb-1", name: "Microcontrollers", slug: "microcontrollers", sort_order: 1, parent_id: null, description: null, image_url: null },
  { id: "fb-2", name: "Sensors", slug: "sensors", sort_order: 2, parent_id: null, description: null, image_url: null },
  { id: "fb-3", name: "Motors & Drivers", slug: "motors-drivers", sort_order: 3, parent_id: null, description: null, image_url: null },
  { id: "fb-4", name: "Robotics", slug: "robotics", sort_order: 4, parent_id: null, description: null, image_url: null },
  { id: "fb-5", name: "Drones", slug: "drones", sort_order: 5, parent_id: null, description: null, image_url: null },
  { id: "fb-6", name: "Development Boards", slug: "development-boards", sort_order: 6, parent_id: null, description: null, image_url: null },
  { id: "fb-7", name: "Batteries & Power", slug: "batteries-power", sort_order: 7, parent_id: null, description: null, image_url: null },
  { id: "fb-8", name: "Communication Modules", slug: "communication", sort_order: 8, parent_id: null, description: null, image_url: null },
];

export function CategoryStrip({ categories }: { categories: Category[] }) {
  const displayCategories = categories.length > 0 ? categories : FALLBACK_CATEGORIES;
  const trackRef = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(false);

  const updateScrollButtons = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }, []);

  useEffect(() => {
    updateScrollButtons();
    window.addEventListener("resize", updateScrollButtons);
    return () => window.removeEventListener("resize", updateScrollButtons);
  }, [updateScrollButtons, displayCategories.length]);

  const scrollTrack = (direction: -1 | 1) => {
    const el = trackRef.current;
    if (!el) return;
    el.scrollBy({ left: direction * el.clientWidth, behavior: "smooth" });
  };

  return (
    <nav className="iyu-cats iyu-glass" aria-label="Categories">
      <div className="iyu-cats__head">
        <h2 className="iyu-cats__title">Explore Categories</h2>
        <p className="iyu-cats__sub">Find exactly what you need</p>
      </div>
      <button
        className="iyu-cats__arrow"
        type="button"
        aria-label="Previous categories"
        data-testid="cats-prev"
        disabled={atStart}
        onClick={() => scrollTrack(-1)}
      >
        <svg aria-hidden="true">
          <use href="#i-left" />
        </svg>
      </button>

      <ul
        ref={trackRef}
        className="iyu-cats__track"
        data-testid="cats-track"
        onScroll={updateScrollButtons}
      >
        {displayCategories.map((cat) => (
          <li key={cat.id}>
            <Link
              className="iyu-cat"
              href={`/shop?category=${encodeURIComponent(cat.slug)}`}
              data-testid={`cat-${cat.slug}`}
              data-source="categories"
            >
              <svg aria-hidden="true">
                <use href={getCategorySymbolId(cat.slug)} />
              </svg>
              <span>{cat.name}</span>
            </Link>
          </li>
        ))}
      </ul>

      <button
        className="iyu-cats__arrow"
        type="button"
        aria-label="Next categories"
        data-testid="cats-next"
        disabled={atEnd}
        onClick={() => scrollTrack(1)}
      >
        <svg aria-hidden="true">
          <use href="#i-right" />
        </svg>
      </button>
    </nav>
  );
}
