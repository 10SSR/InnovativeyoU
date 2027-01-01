import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { FEATURES } from "@/lib/flags";

export const metadata: Metadata = {
  title: "Custom PCB Fabrication",
  description: "Design schematics, inspect Gerbers, and export fabrication files in PCB Studio.",
};

export default function PcbPage() {
  if (!FEATURES.customPcb) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-6 py-16 text-center space-y-4">
        <span className="rounded-full border border-border bg-surface px-3 py-1 text-xs font-medium text-muted">
          Coming soon
        </span>
        <h1 className="font-heading text-3xl font-bold">Custom PCB Fabrication</h1>
        <p className="text-sm text-muted">
          Ordering manufactured custom PCBs is coming soon. In the meantime, you can design
          schematics, lay out boards, inspect Gerbers, and export fabrication files in PCB Studio.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/workspace/tools/pcb-viewer"
            className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-fg hover:opacity-90"
          >
            Open PCB Studio
          </Link>
          <Link
            href="/custom"
            className="rounded-full border border-border bg-surface px-5 py-2.5 text-sm font-medium hover:bg-muted/10"
          >
            View Custom Services
          </Link>
        </div>
      </div>
    );
  }
  redirect("/custom/new?type=custom-pcb");
}
