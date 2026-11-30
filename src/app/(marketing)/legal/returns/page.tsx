import type { Metadata } from "next";

export const metadata: Metadata = { title: "Returns & Refund Policy" };

export default function ReturnsPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-4 text-sm text-muted leading-relaxed">
      <h1 className="font-heading text-3xl font-bold text-text">Returns &amp; Refund Policy</h1>
      <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
        Draft policy for India operations — must be reviewed by a qualified legal professional
        before commercial launch.
      </p>
      <p>
        Components that arrive dead-on-arrival (DOA) or damaged in transit are eligible for
        replacement or refund within 7 days of delivery. Please share an unboxing video and
        multimeter/bench photo via our Contact page.
      </p>
      <p>
        Boards or ICs damaged due to reverse polarity, over-voltage (e.g. applying 5V to 3.3V
        pins), or soldering modifications are not eligible for return.
      </p>
    </div>
  );
}
