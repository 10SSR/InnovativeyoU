import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/security/auth";
import { AdminShopWaitlistClient } from "@/components/admin/admin-shop-waitlist";

export const dynamic = "force-dynamic";

export default async function AdminShopWaitlistPage() {
  const adminUser = await requireAdminUser();
  if (!adminUser) {
    redirect("/sign-in?next=/admin/shop-waitlist");
  }
  return <AdminShopWaitlistClient />;
}
