"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import {
  clearRecentSearches,
  getRecentSearchesServerSnapshot,
  getRecentSearchesSnapshot,
  subscribeRecentSearches,
} from "@/lib/search/recent";

export default function RecentPage() {
  const recentSearches = useSyncExternalStore(
    subscribeRecentSearches,
    getRecentSearchesSnapshot,
    getRecentSearchesServerSnapshot
  );

  return (
    <div className="iyu-wrap" style={{ paddingTop: 28, paddingBottom: 48 }}>
      <div className="iyu-glass" style={{ borderRadius: "var(--iyu-r-lg)", padding: 28 }}>
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontFamily: "var(--iyu-font-display)", fontSize: 28, fontWeight: 700 }}>
              Recent &amp; Viewed
            </h1>
            <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--iyu-muted)" }}>
              Your recent searches stored locally on this device.
            </p>
          </div>
          {recentSearches.length > 0 && (
            <button
              type="button"
              className="iyu-btn iyu-btn--glass iyu-btn--sm"
              onClick={() => clearRecentSearches()}
            >
              Clear all
            </button>
          )}
        </div>

        {recentSearches.length === 0 ? (
          <div className="iyu-empty">
            <p style={{ margin: "0 0 14px" }}>Nothing here yet</p>
            <Link href="/shop" className="iyu-btn iyu-btn--primary iyu-btn--sm">
              Browse All Products
            </Link>
          </div>
        ) : (
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              margin: "20px 0 0",
              display: "grid",
              gap: 8,
            }}
          >
            {recentSearches.map((term) => (
              <li key={term}>
                <Link
                  href={`/search?q=${encodeURIComponent(term)}`}
                  className="iyu-search__row"
                  style={{ background: "var(--iyu-glass-strong)" }}
                >
                  <svg width="18" height="18" aria-hidden="true">
                    <use href="#i-search" />
                  </svg>
                  <span style={{ flex: 1, fontWeight: 500 }}>{term}</span>
                  <span style={{ fontSize: 13, color: "var(--iyu-muted)" }}>Search</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
