import { Suspense } from "react";
import { PartsListClient } from "@/components/shop/parts-list-client";

export const metadata = {
  title: "My parts list",
  description: "Build your personal electronics parts list with specs to look for.",
};

export default function PartsListPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-10 text-sm text-muted-foreground">Loading parts list...</div>}>
      <PartsListClient />
    </Suspense>
  );
}
