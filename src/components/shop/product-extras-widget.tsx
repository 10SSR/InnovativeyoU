"use client";

import { useState } from "react";
import { Truck, Bell, Users, Info } from "lucide-react";
import type { Product } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { useIsShopLive } from "@/components/shop/shop-mode-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";

function estimateDeliveryDays(pincode: string): string | null {
  if (!/^[1-9][0-9]{5}$/.test(pincode)) return null;
  if (pincode.startsWith("560")) return "1–2 business days (Bengaluru Express)";
  if (
    pincode.startsWith("110") ||
    pincode.startsWith("400") ||
    pincode.startsWith("600") ||
    pincode.startsWith("500") ||
    pincode.startsWith("411")
  ) {
    return "2–3 business days (Metro Air)";
  }
  return "4–6 business days (Standard Surface)";
}

export function ProductExtrasWidget({ product }: { product: Product }) {
  const isShopLive = useIsShopLive();
  const [pincode, setPincode] = useState("");
  const [deliveryMsg, setDeliveryMsg] = useState<string | null>(null);
  const [alertLoading, setAlertLoading] = useState(false);

  const [quoteOpen, setQuoteOpen] = useState(false);
  const [org, setOrg] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [quoteQty, setQuoteQty] = useState("20");
  const [submittingQuote, setSubmittingQuote] = useState(false);

  const handleCheckPincode = (e: React.FormEvent) => {
    e.preventDefault();
    const est = estimateDeliveryDays(pincode.trim());
    if (!est) {
      toast("Enter a valid 6-digit Indian pincode", { type: "warning" });
      return;
    }
    setDeliveryMsg(est);
  };

  const handleAlert = async (alertType: "back_in_stock" | "price_drop") => {
    setAlertLoading(true);
    try {
      const res = await fetch("/api/alerts/stock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          productName: product.name,
          alertType,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast(data.message || "Alert saved!", { type: "success" });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save alert", { type: "error" });
    } finally {
      setAlertLoading(false);
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingQuote(true);
    try {
      const res = await fetch("/api/quotes/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          organization: org,
          contactName,
          email,
          productOrKit: `${product.name} (${product.sku})`,
          quantity: Number(quoteQty) || 10,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast(data.message, { type: "success" });
      setQuoteOpen(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to submit quote", { type: "error" });
    } finally {
      setSubmittingQuote(false);
    }
  };

  return (
    <div className="space-y-4">
      {product.attributes?.tradeoff_note && (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-3 text-xs text-muted flex items-start gap-2">
          <Info className="h-4 w-4 text-primary shrink-0 mt-0.5" />
          <span>{product.attributes.tradeoff_note}</span>
        </div>
      )}

      {/* Delivery Estimate by Pincode (only when shop is live) */}
      {isShopLive && (
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-2.5">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <Truck className="h-4 w-4 text-primary" />
            Delivery Estimate
          </p>
          <form onSubmit={handleCheckPincode} className="flex gap-2">
            <Input
              value={pincode}
              onChange={(e) => setPincode(e.target.value)}
              placeholder="Enter 6-digit pincode (e.g. 560001)"
              maxLength={6}
              className="h-9 text-xs"
            />
            <Button type="submit" size="sm" variant="outline">
              Check
            </Button>
          </form>
          {deliveryMsg && (
            <p className="text-xs text-success">
              Estimated delivery: <strong>{deliveryMsg}</strong>
            </p>
          )}
        </div>
      )}

      {/* Back-in-stock / Price-drop Alert (price-drop only when live) */}
      <div className="flex flex-wrap items-center gap-2">
        {isShopLive && (
          product.stock_qty <= 0 ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={alertLoading}
              onClick={() => handleAlert("back_in_stock")}
            >
              <Bell className="h-3.5 w-3.5 text-accent" />
              Notify when back in stock
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={alertLoading}
              onClick={() => handleAlert("price_drop")}
            >
              <Bell className="h-3.5 w-3.5" />
              Price-drop alert
            </Button>
          )
        )}

        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => setQuoteOpen((o) => !o)}
        >
          <Users className="h-3.5 w-3.5 text-primary" />
          {isShopLive ? "Bulk / Class Pricing" : "Bulk / Class Inquiry"}
        </Button>
      </div>

      {quoteOpen && (
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
          <div className="flex flex-wrap gap-2">
            {isShopLive ? (
              <>
                <span className="rounded-lg bg-surface-2 px-2.5 py-1">
                  10+ units: <strong>{formatINR(Math.round(product.price_paise * 0.95))}</strong>
                </span>
                <span className="rounded-lg bg-surface-2 px-2.5 py-1">
                  25+ units: <strong>{formatINR(Math.round(product.price_paise * 0.9))}</strong>
                </span>
                <span className="rounded-lg bg-surface-2 px-2.5 py-1">
                  50+ units: <strong>{formatINR(Math.round(product.price_paise * 0.85))}</strong>
                </span>
              </>
            ) : (
              <span className="rounded-lg bg-surface-2 px-2.5 py-1 font-medium text-warning">
                Pricing coming soon — submit a request for updates
              </span>
            )}
          </div>
          <form onSubmit={handleSubmitQuote} className="grid gap-2 sm:grid-cols-2">
            <Input
              placeholder="School / Club / Team name"
              value={org}
              onChange={(e) => setOrg(e.target.value)}
              required
              className="h-9 text-xs"
            />
            <Input
              placeholder="Your name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              required
              className="h-9 text-xs"
            />
            <Input
              type="email"
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="h-9 text-xs"
            />
            <Input
              type="number"
              min={5}
              placeholder="Quantity"
              value={quoteQty}
              onChange={(e) => setQuoteQty(e.target.value)}
              required
              className="h-9 text-xs"
            />
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit" size="sm" disabled={submittingQuote}>
                {submittingQuote ? "Sending..." : "Request Quote"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
