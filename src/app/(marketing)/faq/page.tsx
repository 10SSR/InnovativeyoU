import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "FAQ",
  description: "Frequently asked questions about InnovativeyoU orders, GST invoices, compatibility, and AI.",
};

const faqs = [
  {
    q: "Can I order components right now?",
    a: "Our online shop is currently in Coming Soon mode while we finalize verified stock and pricing. You can browse specs, check compatibility, use the AI assistant & workspace, and save parts to your personal list or join the launch waitlist.",
  },
  {
    q: "Do you provide GST invoices for college and company purchases?",
    a: "Yes — once the shop opens, every order will include an INR GST breakdown and a downloadable PDF tax invoice from your Order History page.",
  },
  {
    q: "How does the Compatibility Checker work?",
    a: "It runs deterministic electrical rules (operating voltage, 3.3V vs 5V logic levels, motor stall currents, GPIO pin counts, and I2C addresses) using our database. Missing or unverified specs are always flagged as 'Needs Checking' rather than guessed.",
  },
  {
    q: "Are AI Assistant answers always 100% accurate?",
    a: "InnovativeyoU AI uses function calling to read catalogue specs and compatibility rules, and is instructed never to invent ratings. However, always verify critical wiring and LiPo battery setups against official datasheets before powering hardware.",
  },
  {
    q: "What payment methods will be supported when checkout opens?",
    a: "We integrate with Razorpay, supporting UPI, credit/debit cards, netbanking, and popular Indian wallets once purchasing goes live.",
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
