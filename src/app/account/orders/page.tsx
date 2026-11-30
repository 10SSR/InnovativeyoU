import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { Package } from "lucide-react";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { formatINR } from "@/lib/utils/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

async function OrdersListContent() {
  await connection();
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect("/sign-in?next=/account/orders");

  const db = getAdminDb();
  const snap = await db.collection("orders").where("user_id", "==", user.id).get();
  const orders = snap.docs
    .map((d) => ({
      id: d.id,
      ...(d.data() as {
        order_number: string;
        created_at: string;
        payment_status: string;
        status: string;
        total_paise: number;
      }),
    }))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  if (orders.length === 0) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-10 text-center">
        <Package className="mx-auto h-10 w-10 text-muted/50 mb-3" />
        <p className="font-heading text-lg font-semibold">No orders yet</p>
        <p className="mt-1 text-sm text-muted">
          Your completed orders and GST invoices will appear here.
        </p>
        <Link href="/categories" className="mt-4 inline-block">
          <Button size="sm">Start Shopping</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {orders.map((order) => (
        <Link
          key={order.id}
          href={`/account/orders/${order.id}`}
          className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-5 hover:border-primary/50 transition-colors"
        >
          <div>
            <p className="font-mono text-sm font-semibold">{order.order_number}</p>
            <p className="text-xs text-muted">
              {new Date(order.created_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={order.payment_status === "paid" ? "success" : "warning"}>
              {order.status.toUpperCase()}
            </Badge>
            <span className="font-heading text-base font-bold">
              {formatINR(order.total_paise)}
            </span>
          </div>
        </Link>
      ))}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
      <h1 className="font-heading text-3xl font-bold">Order History</h1>
      <Suspense fallback={<div className="h-64 rounded-2xl bg-surface animate-pulse" />}>
        <OrdersListContent />
      </Suspense>
    </div>
  );
}
