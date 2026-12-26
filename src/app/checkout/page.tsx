import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { isEffectiveShopLive } from "@/lib/shop-mode.server";
import { CheckoutClient } from "@/components/checkout/checkout-client";
import type { Address } from "@/types/domain";

async function CheckoutContent({
  searchParams,
}: {
  searchParams: Promise<{ coupon?: string }>;
}) {
  await connection();
  if (!(await isEffectiveShopLive())) {
    redirect("/shop?notice=coming_soon");
  }
  const { user } = await getCurrentUserAndProfile();
  if (!user) {
    redirect("/sign-in?next=/checkout");
  }

  const sp = await searchParams;
  const db = getAdminDb();
  const snap = await db.collection("addresses").where("user_id", "==", user.id).get();
  const addresses = snap.docs.map((d) => ({ id: d.id, ...d.data() })) as Address[];

  return (
    <CheckoutClient
      savedAddresses={addresses}
      userEmail={user.email ?? ""}
      couponCode={sp.coupon}
    />
  );
}

export default function CheckoutPage(props: { searchParams: Promise<{ coupon?: string }> }) {
  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="font-heading text-3xl font-bold mb-6">Checkout</h1>
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <CheckoutContent searchParams={props.searchParams} />
      </Suspense>
    </div>
  );
}
