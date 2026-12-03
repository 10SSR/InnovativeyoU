"use client";

import { LiveSearchInput } from "./live-search-input";

export function HomeSearchBar() {
  return (
    <LiveSearchInput
      variant="hero"
      placeholder="Search 'arduno uno', 'drone', 'motor for small robot', 'detect obstacles'..."
    />
  );
}
