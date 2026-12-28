import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { resolveStudioRequestAuth } from "@/lib/studio/auth-helper";
import { CatalogueBrowser } from "@/components/catalogue/catalogue-browser";

export const metadata = {
  title: "InnovativeyoU",
  robots: { index: false, follow: false },
};

async function AdminCatalogueContent() {
  await connection();
  const { user, profile } = await resolveStudioRequestAuth();
  if (!user || profile?.role !== "admin") {
    notFound();
  }
  return <CatalogueBrowser />;
}

export default function CataloguePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1440px] px-4 py-8">
          <div className="h-[600px] animate-pulse rounded-3xl bg-surface" />
        </div>
      }
    >
      <AdminCatalogueContent />
    </Suspense>
  );
}
