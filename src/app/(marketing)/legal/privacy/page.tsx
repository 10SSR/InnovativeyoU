import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPolicyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-4 text-sm text-muted leading-relaxed">
      <h1 className="font-heading text-3xl font-bold text-text">Privacy Policy</h1>
      <p className="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs text-warning">
        Draft policy aligned with Indian DPDP Act principles — must be reviewed by a qualified
        legal professional before commercial launch.
      </p>
      <p>
        We collect only the information needed to process orders, provide GST invoices, and power
        your Project Workspace and AI Assistant conversations. Payment card/UPI details are handled
        directly by Razorpay and are never stored on InnovativeyoU servers.
      </p>
      <p>
        You may delete your account and personal files anytime from your Account settings page.
      </p>
    </div>
  );
}
