import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Frequently asked questions about InnovativeyoU orders, GST invoices, compatibility, and AI.",
};

const faqs = [
  {
    q: "Do you provide GST invoices for college and company purchases?",
    a: "Yes. Every order includes an INR GST breakdown and a downloadable PDF tax invoice from your Order History page.",
  },
  {
    q: "How does the Compatibility Checker work?",
    a: "It runs deterministic electrical rules (operating voltage, 3.3V vs 5V logic levels, motor stall currents, GPIO pin counts, and I2C addresses) using our database. Missing or unverified specs are always flagged as 'Needs Checking' rather than guessed.",
  },
  {
    q: "Are AI Assistant answers always 100% accurate?",
    a: "InnovativeyoU AI uses function calling to read real catalogue prices, stock, and compatibility results, and is instructed never to invent specs. However, always verify critical wiring and LiPo battery setups against official datasheets before powering hardware.",
  },
  {
    q: "What payment methods are supported?",
    a: "We use Razorpay, supporting UPI, credit/debit cards, netbanking, and popular Indian wallets.",
  },
];

export default function FaqPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 space-y-6">
      <h1 className="font-heading text-3xl font-bold">Frequently Asked Questions</h1>
      <div className="space-y-4">
        {faqs.map((f) => (
          <div key={f.q} className="rounded-2xl border border-border bg-surface p-5 space-y-2">
            <h2 className="font-heading text-base font-semibold">{f.q}</h2>
            <p className="text-sm text-muted leading-relaxed">{f.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
