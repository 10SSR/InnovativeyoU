import { Suspense } from "react";
import { PartsListClient } from "@/components/shop/parts-list-client";

export const metadata = {
  title: "My parts list",
  description: "Build your personal electronics parts list with specs to look for.",
};

export default function PartsListPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-4">
          <div className="h-8 w-52 rounded-lg bg-surface border border-border animate-pulse" />
          <div className="h-44 rounded-2xl bg-surface border border-border animate-pulse" />
        </div>
      }
    >
      <PartsListClient />
    </Suspense>
  );
}
