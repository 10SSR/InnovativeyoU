import { Suspense } from "react";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { requireAdminUser } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { AdminDashboardClient } from "@/components/admin/admin-dashboard-client";
import type { Category, Product } from "@/types/domain";

async function AdminContent() {
  await connection();
  const adminUser = await requireAdminUser();
  if (!adminUser) {
    redirect("/");
  }

  const db = getAdminDb();
  const today = new Date().toISOString().slice(0, 10);

  const [
    prodSnap,
    catSnap,
    orderSnap,
    couponSnap,
    synSnap,
    cfgSnap,
    searchSnap,
    aiUsageSnap,
    auditSnap,
  ] = await Promise.all([
    db.collection("products").get(),
    db.collection("categories").orderBy("sort_order", "asc").get(),
    db.collection("orders").orderBy("created_at", "desc").limit(50).get(),
    db.collection("coupons").get(),
    db.collection("search_synonyms").get(),
    db.collection("site_config").get(),
    db.collection("search_logs").orderBy("created_at", "desc").limit(15).get(),
    db.collection("ai_usage").where("day", "==", today).get(),
    db.collection("audit_log").orderBy("created_at", "desc").limit(50).get(),
  ]);

  const aiRequestsToday = aiUsageSnap.docs.reduce(
    (sum, d) => sum + Number(d.data().request_count ?? 0),
    0
  );

  return (
    <AdminDashboardClient
      initialProducts={prodSnap.docs.map((d) => ({ ...(d.data() as Product), id: d.id }))}
      categories={catSnap.docs.map((d) => ({ ...(d.data() as Category), id: d.id }))}
      initialOrders={
        orderSnap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
          profiles: { email: d.data().user_email ?? null, full_name: null },
        })) as never[]
      }
      initialCoupons={couponSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as never[]}
      initialSynonyms={synSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as never[]}
      initialConfig={cfgSnap.docs.map((d) => ({ key: d.id, value: d.data() })) as never[]}
      topSearches={searchSnap.docs.map((d) => d.data()) as never[]}
      aiRequestsToday={aiRequestsToday}
      auditLogs={auditSnap.docs.map((d) => ({ id: d.id, ...d.data() })) as never[]}
    />
  );
}

export default function AdminPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 space-y-6">
      <div>
        <h1 className="font-heading text-3xl font-bold">Admin Console</h1>
        <p className="text-sm text-muted">
          Manage catalogue, orders, coupons, search synonyms, site settings, and audit logs.
        </p>
      </div>
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <AdminContent />
      </Suspense>
    </div>
  );
}
