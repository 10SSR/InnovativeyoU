import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-4 text-sm text-muted leading-relaxed">
      <h1 className="font-heading text-3xl font-bold text-text">Terms of Service</h1>
      <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
        Draft terms for India operations — must be reviewed by a qualified legal professional
        before commercial launch.
      </p>
      <p>
        By using InnovativeyoU, you agree to use all electronic components, batteries, and AI
        wiring suggestions responsibly and in accordance with manufacturer datasheets and electrical
        safety standards.
      </p>
      <p>
        All prices are listed in Indian Rupees (INR) inclusive of applicable GST unless stated
        otherwise.
      </p>
    </div>
  );
}
