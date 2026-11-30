import type { Metadata } from "next";

export const metadata: Metadata = { title: "Shipping Policy" };

export default function ShippingPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-4 text-sm text-muted leading-relaxed">
      <h1 className="font-heading text-3xl font-bold text-text">Shipping Policy</h1>
      <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
        Draft policy for India operations — must be reviewed by a qualified legal professional
        before commercial launch.
      </p>
      <p>
        Orders placed before 2:00 PM IST on business days are typically dispatched within 24–48
        hours from our fulfilment centre. Standard shipping is free on orders above ₹1,499;
        orders below ₹1,499 carry a flat ₹79 shipping fee.
      </p>
      <p>
        LiPo batteries and hazardous cells may be shipped via surface courier in compliance with
        Indian aviation and courier safety regulations.
      </p>
    </div>
  );
}
