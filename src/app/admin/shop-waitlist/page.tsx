import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/security/auth";
import { AdminShopWaitlistClient } from "@/components/admin/admin-shop-waitlist";

async function AdminShopWaitlistContent() {
  await connection();
  const adminUser = await requireAdminUser();
  if (!adminUser) {
    redirect("/sign-in?next=/admin/shop-waitlist");
  }
  return <AdminShopWaitlistClient />;
}

export default function AdminShopWaitlistPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-5xl px-4 py-10 text-sm text-muted-foreground">
          Loading waitlist...
        </div>
      }
    >
      <AdminShopWaitlistContent />
    </Suspense>
  );
}
