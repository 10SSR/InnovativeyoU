import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { notFound, redirect } from "next/navigation";
import { getCurrentUserAndProfile } from "@/lib/security/auth";
import { getAdminDb } from "@/lib/firebase/admin";
import { formatINR } from "@/lib/utils/format";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DownloadInvoiceButton } from "@/components/checkout/download-invoice-button";
import type { InvoiceOrder } from "@/lib/payments/invoice";

const STATUS_STEPS = ["pending", "confirmed", "packed", "shipped", "delivered"];

async function OrderDetailContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { user } = await getCurrentUserAndProfile();
  if (!user) redirect("/sign-in");

  const { id } = await params;
  const db = getAdminDb();
  const snap = await db.collection("orders").doc(id).get();
  if (!snap.exists || snap.data()?.user_id !== user.id) notFound();

  const order = snap.data() as InvoiceOrder & {
    status: string;
    tracking_number?: string | null;
  };

  const storeCfg = await db.collection("site_config").doc("store_info").get();
  const gstin = (storeCfg.data() as { gstin?: string } | undefined)?.gstin;
  const activeStepIdx = STATUS_STEPS.indexOf(order.status);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/account/orders" className="text-xs text-primary hover:underline">
            &larr; All Orders
          </Link>
          <h1 className="font-heading text-2xl font-bold mt-1">
            Order <span className="font-mono">{order.order_number}</span>
          </h1>
          <p className="text-xs text-muted">
            Placed on {new Date(order.created_at).toLocaleString("en-IN")}
          </p>
        </div>
        <DownloadInvoiceButton order={order} gstin={gstin} />
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Order Status</CardTitle>
          <Badge variant={order.payment_status === "paid" ? "success" : "warning"}>
            Payment: {order.payment_status.toUpperCase()}
          </Badge>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-5 gap-2 text-center text-xs">
            {STATUS_STEPS.map((step, idx) => {
              const reached = activeStepIdx >= idx;
              return (
                <div
                  key={step}
                  className={`rounded-xl border p-2.5 capitalize ${
                    reached
                      ? "border-primary/50 bg-primary/10 text-primary font-semibold"
                      : "border-border bg-bg text-muted"
                  }`}
                >
                  {step}
                </div>
              );
            })}
          </div>
          {order.tracking_number && (
            <p className="mt-3 text-xs text-muted">
              Tracking Number: <span className="font-mono text-text">{order.tracking_number}</span>
            </p>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Items</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {(() => {
              const items = order.order_items as (InvoiceOrder["order_items"][number] & {
                kit_group_id?: string | null;
                kit_name?: string | null;
              })[];
              const groups = new Map<string, typeof items>();
              const standalone: typeof items = [];
              for (const item of items) {
                if (item.kit_group_id) {
                  const arr = groups.get(item.kit_group_id) ?? [];
                  arr.push(item);
                  groups.set(item.kit_group_id, arr);
                } else {
                  standalone.push(item);
                }
              }
              return (
                <>
                  {Array.from(groups.entries()).map(([gid, gItems]) => (
                    <div key={gid} className="rounded-xl border border-primary/30 bg-primary/5 p-3 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-primary">
                        <span>Kit: {gItems[0]?.kit_name ?? "Project Kit"}</span>
                        <span>{gItems.length} parts</span>
                      </div>
                      {gItems.map((item, idx) => (
                        <div key={idx} className="flex justify-between gap-2 border-b border-border/50 pb-1.5 last:border-b-0 last:pb-0">
                          <div>
                            <p className="font-medium">{item.name_snapshot}</p>
                            <p className="text-xs text-muted font-mono">
                              {item.sku_snapshot} &times; {item.quantity}
                            </p>
                          </div>
                          <span className="font-mono">
                            {formatINR(item.price_paise_snapshot * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ))}
                  {standalone.map((item, idx) => (
                    <div key={idx} className="flex justify-between gap-2 border-b border-border/60 pb-2">
                      <div>
                        <p className="font-medium">{item.name_snapshot}</p>
                        <p className="text-xs text-muted font-mono">
                          {item.sku_snapshot} &times; {item.quantity}
                        </p>
                      </div>
                      <span className="font-mono">
                        {formatINR(item.price_paise_snapshot * item.quantity)}
                      </span>
                    </div>
                  ))}
                </>
              );
            })()}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Summary &amp; Address</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-muted">Subtotal</span>
                <span className="font-mono">{formatINR(order.subtotal_paise)}</span>
              </div>
              {order.discount_paise > 0 && (
                <div className="flex justify-between text-success">
                  <span>Discount</span>
                  <span className="font-mono">-{formatINR(order.discount_paise)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs text-muted">
                <span>Included GST</span>
                <span className="font-mono">{formatINR(order.gst_paise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Shipping</span>
                <span className="font-mono">
                  {order.shipping_paise === 0 ? "FREE" : formatINR(order.shipping_paise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-heading text-base font-bold">
                <span>Total</span>
                <span>{formatINR(order.total_paise)}</span>
              </div>
            </div>
            <div className="border-t border-border pt-3 text-xs text-muted">
              <p className="font-semibold text-text">{order.shipping_address.name}</p>
              <p>
                {order.shipping_address.line1}
                {order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ""}
              </p>
              <p>
                {order.shipping_address.city}, {order.shipping_address.state} -{" "}
                {order.shipping_address.pincode}
              </p>
              <p>Phone: {order.shipping_address.phone}</p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function OrderDetailPage(props: { params: Promise<{ id: string }> }) {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <Suspense fallback={<div className="h-96 rounded-2xl bg-surface animate-pulse" />}>
        <OrderDetailContent params={props.params} />
      </Suspense>
    </div>
  );
}
