import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/security/auth";
import { getEffectiveShopMode } from "@/lib/shop-mode.server";
import { getShopMode } from "@/lib/shop-mode";
import { getAdminDb } from "@/lib/firebase/admin";
import { AdminShopToggle } from "@/components/admin/admin-shop-toggle";

export const dynamic = "force-dynamic";

export default async function AdminShopPage() {
  const adminUser = await requireAdminUser();
  if (!adminUser) {
    redirect("/sign-in?next=/admin/shop");
  }

  const mode = await getEffectiveShopMode();
  const envMode = getShopMode();

  let updatedAt: string | null = null;
  let updatedBy: string | null = null;
  try {
    const db = getAdminDb();
    const snap = await db.collection("siteConfig").doc("shop").get();
    if (snap.exists) {
      const data = snap.data();
      updatedAt = typeof data?.updatedAt === "string" ? data.updatedAt : null;
      updatedBy = typeof data?.updatedBy === "string" ? data.updatedBy : null;
    }
  } catch {
    // ignore
  }

  return (
    <AdminShopToggle
      initialMode={mode}
      envMode={envMode}
      initialUpdatedAt={updatedAt}
      initialUpdatedBy={updatedBy}
    />
  );
}
