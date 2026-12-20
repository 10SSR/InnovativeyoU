import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb, isFirebaseAdminConfigured } from "@/lib/firebase/admin";
import { getCustomUploadLimits } from "@/lib/custom/files";
import { FEATURES } from "@/lib/flags";
import type { CustomOptionItem, CustomRateCard, CustomRequestType } from "@/lib/custom/types";
import { CustomRequestForm } from "@/components/custom/custom-request-form";

export const metadata: Metadata = {
  title: "New Custom Request — InnovativeyoU",
};

async function CustomNewContent({
  searchParams,
}: {
  searchParams: Promise<{ type?: string; description?: string }>;
}) {
  await connection();
  const sp = await searchParams;
  const { user } = await getCurrentUserAndProfile();
  const limits = getCustomUploadLimits();

  let options: CustomOptionItem[] = [];
  let rateCard: CustomRateCard | null = null;

  if (isFirebaseAdminConfigured()) {
    try {
      const db = getAdminDb();
      const [optSnap, rateSnap] = await Promise.all([
        db.collection("custom_options").get(),
        db.collection("custom_rates").doc("default").get(),
      ]);
      options = optSnap.docs.map((d) => ({ id: d.id, ...d.data() }) as CustomOptionItem);
      if (rateSnap.exists) rateCard = rateSnap.data() as CustomRateCard;
    } catch {
      // non-blocking
    }
  }

  const validTypes: CustomRequestType[] = [
    "3d-print",
    "custom-design",
    "custom-build",
    "custom-pcb",
  ];
  const initialType: CustomRequestType = validTypes.includes(sp.type as CustomRequestType)
    ? (sp.type as CustomRequestType)
    : "3d-print";

  return (
    <CustomRequestForm
      initialType={initialType}
      initialDescription={sp.description ?? ""}
      isSignedIn={Boolean(user)}
      userEmail={user?.email ?? null}
      options={options}
      rateCard={rateCard}
      maxFileMb={limits.maxFileMb}
      maxFiles={limits.maxFiles}
      pcbEnabled={FEATURES.customPcb}
    />
  );
}

export default function CustomNewPage(props: {
  searchParams: Promise<{ type?: string; description?: string }>;
}) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-2xl font-bold text-text">
          Request a Custom Project or 3D Print
        </h1>
        <p className="text-sm text-muted">
          Upload your CAD/STL/reference files or describe your build. Our team reviews every
          request and sends a formal quote.
        </p>
      </div>
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <CustomNewContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
