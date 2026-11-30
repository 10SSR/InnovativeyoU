"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";

export function HomeSearchBar() {
  const router = useRouter();
  const [query, setQuery] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="flex items-center gap-2 rounded-2xl border border-border bg-surface p-2 shadow-lg focus-within:border-primary"
      role="search"
    >
      <Search className="ml-2 h-5 w-5 shrink-0 text-muted" />
      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search 'arduno uno', 'motor for small robot', '3.3V sensor'..."
        aria-label="Smart component search"
        className="h-10 flex-1 bg-transparent px-2 text-sm text-text placeholder:text-muted focus:outline-none"
      />
      <Button type="submit" size="md">
        <Sparkles className="h-4 w-4" />
        Search
      </Button>
    </form>
  );
}
