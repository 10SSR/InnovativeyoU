import Link from "next/link";
import { BrandLogo } from "./brand-logo";

export function Footer() {
  return (
    <footer
      className="mt-auto border-t border-border bg-surface"
      style={{ paddingBottom: "calc(72px + env(safe-area-inset-bottom, 0px))" }}
    >
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <BrandLogo size="sm" />
            <p className="text-sm text-muted leading-relaxed">
              Idea to working prototype: find it, check it, buy it, build it. Built for Indian
              makers, students, robotics teams, and hardware startups.
            </p>
            <p className="text-xs text-muted">Prices in INR &bull; GST-ready invoices</p>
          </div>

          <div>
            <h4 className="font-heading text-sm font-semibold text-text">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>
                <Link href="/shop" className="hover:text-primary transition-colors">
                  All Components
                </Link>
              </li>
              <li>
                <Link href="/kits" className="hover:text-primary transition-colors">
                  Project Kits
                </Link>
              </li>
              <li>
                <Link href="/compatibility" className="hover:text-primary transition-colors">
                  Compatibility Checker
                </Link>
              </li>
              <li>
                <Link href="/workspace" className="hover:text-primary transition-colors">
                  Project Workspace
                </Link>
              </li>
              <li>
                <Link href="/ai" className="hover:text-ai transition-colors">
                  Ask InnovativeyoU AI
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-heading text-sm font-semibold text-text">Resources</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>
                <Link href="/about" className="hover:text-primary transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/blog" className="hover:text-primary transition-colors">
                  Engineering Guides
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-primary transition-colors">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-primary transition-colors">
                  Contact Support
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-heading text-sm font-semibold text-text">Policies</h4>
            <ul className="mt-3 space-y-2 text-sm text-muted">
              <li>
                <Link href="/legal/shipping" className="hover:text-primary transition-colors">
                  Shipping Policy
                </Link>
              </li>
              <li>
                <Link href="/legal/returns" className="hover:text-primary transition-colors">
                  Returns &amp; Refunds
                </Link>
              </li>
              <li>
                <Link href="/legal/privacy" className="hover:text-primary transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/legal/terms" className="hover:text-primary transition-colors">
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-border pt-6 text-xs text-muted sm:flex-row">
          <p>&copy; 2026 InnovativeyoU. All rights reserved.</p>
          <p>
            Safety note: Always verify electrical ratings on official datasheets before powering
            hardware.
          </p>
        </div>
      </div>
    </footer>
  );
}
