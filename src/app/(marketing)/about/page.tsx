import type { Metadata } from "next";
import Link from "next/link";
import { Cpu, ShieldCheck, Sparkles, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "About InnovativeyoU",
  description: "Idea to working prototype: our mission for Indian makers, students, and hardware teams.",
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 space-y-8">
      <div className="space-y-3">
        <h1 className="font-heading text-4xl font-bold">
          About Innovativeyo<span className="text-accent">U</span>
        </h1>
        <p className="text-lg text-muted">
          Idea to working prototype: find it, check it, plan it, build it.
        </p>
      </div>

      <p className="text-sm leading-relaxed text-muted">
        InnovativeyoU was built for engineering students, college robotics clubs, hobbyists, and
        hardware startups across India. Buying electronics online often means guessing whether a
        3.3V microcontroller will survive a 5V sensor or whether a motor driver can handle stall
        currents. We combine a curated component catalogue with a deterministic compatibility checker,
        a project workspace, and an honest Gemini AI engineering assistant.
      </p>

      <div className="grid gap-4 sm:grid-cols-2">
        {[
          {
            icon: ShieldCheck,
            title: "Verified vs Unverified Transparency",
            desc: "We never invent specs. If an electrical rating is not confirmed against a datasheet, we label it Not Verified.",
          },
          {
            icon: Cpu,
            title: "Deterministic Safety Checks",
            desc: "Logic-level mismatches, missing flyback diodes, and current overloads are caught by rule-based code before you power up.",
          },
          {
            icon: Sparkles,
            title: "AI Grounded in Real Stock",
            desc: "InnovativeyoU AI queries our live catalogue and compatibility engine so recommendations match real parts and INR prices.",
          },
          {
            icon: Wrench,
            title: "Workspace to Bench",
            desc: "Save BOMs, wiring tables, code snippets, and private schematics in your project workspace.",
          },
        ].map((item) => (
          <div key={item.title} className="rounded-2xl border border-border bg-surface p-5 space-y-2">
            <item.icon className="h-5 w-5 text-primary" />
            <h2 className="font-heading text-base font-semibold">{item.title}</h2>
            <p className="text-xs text-muted leading-relaxed">{item.desc}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-3">
        <Link href="/categories">
          <Button>Explore Components</Button>
        </Link>
        <Link href="/contact">
          <Button variant="outline">Contact Us</Button>
        </Link>
      </div>
    </div>
  );
}
