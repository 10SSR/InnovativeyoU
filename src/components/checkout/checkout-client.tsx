"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { ShieldCheck, MapPin, CreditCard } from "lucide-react";
import { useCartStore } from "@/stores/cart-store";
import { computeCartPricing } from "@/lib/cart/kit-groups";
import type { Address } from "@/types/domain";
import { formatINR } from "@/lib/utils/format";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

export function CheckoutClient({
  savedAddresses,
  userEmail,
  couponCode,
}: {
  savedAddresses: Address[];
  userEmail: string;
  couponCode?: string;
}) {
  const router = useRouter();
  const { items, clearCart } = useCartStore();
  const [selectedAddressId, setSelectedAddressId] = useState<string>(
    savedAddresses.find((a) => a.is_default)?.id ?? savedAddresses[0]?.id ?? "new"
  );
  const [newAddr, setNewAddr] = useState({
    name: "",
    line1: "",
    line2: "",
    city: "",
    state: "",
    pincode: "",
    phone: "",
  });
  const [processing, setProcessing] = useState(false);

  const pricing = computeCartPricing(items);
  const subtotalPaise = pricing.subtotalPaise;
  const shippingPaise = subtotalPaise >= 149900 || items.length === 0 ? 0 : 7900;
  const totalPaise = subtotalPaise + shippingPaise;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      toast("Your cart is empty", { type: "warning" });
      return;
    }

    const address =
      selectedAddressId === "new"
        ? newAddr
        : savedAddresses.find((a) => a.id === selectedAddressId);

    if (!address) {
      toast("Please select or enter a shipping address", { type: "warning" });
      return;
    }

    setProcessing(true);
    try {
      const res = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
            kitId: i.kitId ?? null,
            kitGroupId: i.kitGroupId ?? null,
            kitName: i.kitName ?? null,
          })),
          address: {
            name: address.name,
            line1: address.line1,
            line2: address.line2 || undefined,
            city: address.city,
            state: address.state,
            pincode: address.pincode,
            phone: address.phone,
          },
          couponCode: couponCode || undefined,
          paymentMethod: "razorpay",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Checkout failed");

      if (!window.Razorpay) {
        throw new Error("Razorpay SDK failed to load. Please refresh and try again.");
      }

      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.amountPaise,
        currency: "INR",
        name: "InnovativeyoU",
        description: `Order ${data.orderNumber}`,
        order_id: data.razorpayOrderId,
        prefill: {
          name: address.name,
          email: userEmail,
          contact: address.phone,
        },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          const verifyRes = await fetch("/api/checkout/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId: data.orderId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            }),
          });
          const verifyData = await verifyRes.json();
          if (!verifyRes.ok) {
            toast("Payment verification failed", {
              description: verifyData.error,
              type: "error",
            });
            return;
          }
          clearCart();
          toast("Order confirmed!", { type: "success" });
          router.push(`/account/orders/${data.orderId}`);
        },
      });
      rzp.open();
    } catch (err) {
      toast("Checkout error", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="lazyOnload" />
      <form onSubmit={handlePlaceOrder} className="grid gap-8 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5 text-primary" />
              Shipping Address
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {savedAddresses.map((addr) => (
              <label
                key={addr.id}
                className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3.5 text-sm ${
                  selectedAddressId === addr.id
                    ? "border-primary bg-primary/5"
                    : "border-border bg-bg"
                }`}
              >
                <input
                  type="radio"
                  name="address"
                  checked={selectedAddressId === addr.id}
                  onChange={() => setSelectedAddressId(addr.id)}
                  className="mt-1"
                />
                <div>
                  <p className="font-semibold">{addr.name}</p>
                  <p className="text-xs text-muted">
                    {addr.line1}
                    {addr.line2 ? `, ${addr.line2}` : ""}, {addr.city}, {addr.state} -{" "}
                    {addr.pincode}
                  </p>
                  <p className="text-xs text-muted">Ph: {addr.phone}</p>
                </div>
              </label>
            ))}

            <label
              className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3.5 text-sm ${
                selectedAddressId === "new" ? "border-primary bg-primary/5" : "border-border bg-bg"
              }`}
            >
              <input
                type="radio"
                name="address"
                checked={selectedAddressId === "new"}
                onChange={() => setSelectedAddressId("new")}
              />
              <span className="font-medium">Ship to a new address</span>
            </label>

            {selectedAddressId === "new" && (
              <div className="space-y-3 rounded-xl border border-border bg-bg p-4">
                <Input
                  placeholder="Full name"
                  required
                  value={newAddr.name}
                  onChange={(e) => setNewAddr({ ...newAddr, name: e.target.value })}
                />
                <Input
                  placeholder="Address line 1"
                  required
                  value={newAddr.line1}
                  onChange={(e) => setNewAddr({ ...newAddr, line1: e.target.value })}
                />
                <Input
                  placeholder="Address line 2 (optional)"
                  value={newAddr.line2}
                  onChange={(e) => setNewAddr({ ...newAddr, line2: e.target.value })}
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="City"
                    required
                    value={newAddr.city}
                    onChange={(e) => setNewAddr({ ...newAddr, city: e.target.value })}
                  />
                  <Input
                    placeholder="State"
                    required
                    value={newAddr.state}
                    onChange={(e) => setNewAddr({ ...newAddr, state: e.target.value })}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="6-digit Pincode"
                    required
                    pattern="^[1-9][0-9]{5}$"
                    value={newAddr.pincode}
                    onChange={(e) => setNewAddr({ ...newAddr, pincode: e.target.value })}
                  />
                  <Input
                    placeholder="10-digit Mobile"
                    required
                    pattern="^[6-9][0-9]{9}$"
                    value={newAddr.phone}
                    onChange={(e) => setNewAddr({ ...newAddr, phone: e.target.value })}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5 text-primary" />
              Payment Summary
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2 text-sm">
              {items.map((item) => (
                <div key={item.productId} className="flex justify-between gap-2 text-xs">
                  <span className="truncate text-muted">
                    {item.quantity} × {item.name}
                  </span>
                  <span className="font-mono">{formatINR(item.pricePaise * item.quantity)}</span>
                </div>
              ))}
              <div className="border-t border-border pt-2 flex justify-between">
                <span className="text-muted">Subtotal (incl. GST)</span>
                <span className="font-mono">{formatINR(subtotalPaise)}</span>
              </div>
              {couponCode && (
                <div className="flex justify-between text-xs text-success">
                  <span>Coupon ({couponCode})</span>
                  <span>Applied on server</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted">Shipping</span>
                <span className="font-mono">
                  {shippingPaise === 0 ? "FREE" : formatINR(shippingPaise)}
                </span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-heading text-lg font-bold">
                <span>Payable</span>
                <span>{formatINR(totalPaise)}</span>
              </div>
            </div>

            <Button type="submit" className="w-full" size="lg" disabled={processing || items.length === 0}>
              <ShieldCheck className="h-4 w-4" />
              {processing ? "Starting Razorpay..." : "Pay with Razorpay (UPI / Card)"}
            </Button>
            <p className="text-[11px] text-muted text-center">
              Server-verified signature &amp; atomic stock reservation.
            </p>
          </CardContent>
        </Card>
      </form>
    </>
  );
}
