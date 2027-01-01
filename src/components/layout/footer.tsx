import Link from "next/link";

export function Footer() {
  return (
    <footer
      className="iyu-footer mt-auto border-t border-[#242933] bg-[#090b0f] text-[#e5e7eb]"
      style={{ paddingBottom: "calc(72px + env(safe-area-inset-bottom, 0px))" }}
    >
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo.dark.svg"
                alt=""
                aria-hidden="true"
                width={36}
                height={36}
                className="iyu-footer__logo-dark rounded-lg object-contain"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo.light.svg"
                alt=""
                aria-hidden="true"
                width={36}
                height={36}
                className="iyu-footer__logo-light rounded-lg object-contain"
              />
              <span className="iyu-footer__brand-name font-heading text-base font-bold text-white">
                InnovativeyoU
              </span>
            </Link>
            <p className="text-sm text-[#9ca3af] leading-relaxed">
              Idea to working prototype: find it, check it, plan it, build it. Built for Indian
              makers, students, robotics teams, and hardware startups.
            </p>
            <p className="text-xs text-[#9ca3af]">Prices in INR &bull; GST-ready invoices when shop opens</p>
          </div>

          <div>
            <h4 className="font-heading text-sm font-semibold text-white">Platform</h4>
            <ul className="mt-3 space-y-2 text-sm text-[#9ca3af]">
              <li>
                <Link href="/shop" className="hover:text-[#e5a928] transition-colors">
                  All Components
                </Link>
              </li>
              <li>
                <Link href="/kits" className="hover:text-[#e5a928] transition-colors">
                  Project Kits
                </Link>
              </li>
              <li>
                <Link href="/compatibility" className="hover:text-[#e5a928] transition-colors">
                  Compatibility Checker
                </Link>
              </li>
              <li>
                <Link href="/workspace" className="hover:text-[#e5a928] transition-colors">
                  Project Workspace
                </Link>
              </li>
              <li>
                <Link href="/ai" className="hover:text-[#e5a928] transition-colors">
                  Ask InnovativeyoU AI
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-heading text-sm font-semibold text-white">Resources</h4>
            <ul className="mt-3 space-y-2 text-sm text-[#9ca3af]">
              <li>
                <Link href="/about" className="hover:text-[#e5a928] transition-colors">
                  About Us
                </Link>
              </li>
              <li>
                <Link href="/blog" className="hover:text-[#e5a928] transition-colors">
                  Engineering Guides
                </Link>
              </li>
              <li>
                <Link href="/faq" className="hover:text-[#e5a928] transition-colors">
                  FAQ
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-[#e5a928] transition-colors">
                  Contact Support
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h4 className="font-heading text-sm font-semibold text-white">Policies</h4>
            <ul className="mt-3 space-y-2 text-sm text-[#9ca3af]">
              <li>
                <Link href="/legal/shipping" className="hover:text-[#e5a928] transition-colors">
                  Shipping Policy
                </Link>
              </li>
              <li>
                <Link href="/legal/returns" className="hover:text-[#e5a928] transition-colors">
                  Returns &amp; Refunds
                </Link>
              </li>
              <li>
                <Link href="/legal/privacy" className="hover:text-[#e5a928] transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/legal/terms" className="hover:text-[#e5a928] transition-colors">
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-[#242933] pt-6 text-xs text-[#9ca3af] sm:flex-row">
          <p>&copy; 2027 InnovativeyoU. All rights reserved.</p>
          <p>
            Safety note: Always verify electrical ratings on official datasheets before powering
            hardware.
          </p>
        </div>
      </div>
    </footer>
  );
}
