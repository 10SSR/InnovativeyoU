import Link from "next/link";
import { Cpu } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-border bg-surface text-primary">
        <Cpu className="h-7 w-7" />
      </div>
      <h1 className="font-heading text-3xl font-bold">404 — Trace Not Found</h1>
      <p className="mt-2 text-sm text-muted">
        The component, kit, or page you requested does not exist or may have been moved.
      </p>
      <div className="mt-6 flex gap-3">
        <Link href="/">
          <Button>Back to Home</Button>
        </Link>
        <Link href="/categories">
          <Button variant="outline">Browse Store</Button>
        </Link>
      </div>
    </div>
  );
}
