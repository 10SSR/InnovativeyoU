import type { Metadata } from "next";
import { Suspense } from "react";
import { Plus_Jakarta_Sans, Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import "./iyu-ui.css";
import "./iyu-theme-overrides.css";
import "./ai-panel.css";
import { ThemeProvider } from "@/components/providers/theme-provider";
import { QueryProvider } from "@/components/providers/query-provider";
import { SvgSprite } from "@/components/layout/svg-sprite";
import { AppShell } from "@/components/layout/app-shell";
import { Footer } from "@/components/layout/footer";
import { CartDrawer } from "@/components/shop/cart-drawer";
import { CompareTray } from "@/components/shop/compare-tray";
import { FloatingAssistant } from "@/components/ai/floating-assistant";
import { CookieNotice } from "@/components/layout/cookie-notice";
import { Toaster } from "@/components/ui/toast";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "700", "800"],
  variable: "--iyu-font-display",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--iyu-font-body",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "InnovativeyoU — Turn Ideas into Innovations",
    template: "%s | InnovativeyoU",
  },
  description:
    "Explore electronics, robotics and engineering projects with the power of AI.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"),
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/images/brand-mark.png", type: "image/png", sizes: "180x180" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: "InnovativeyoU — Turn Ideas into Innovations",
    description:
      "Explore electronics, robotics and engineering projects with the power of AI.",
    siteName: "InnovativeyoU",
    type: "website",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "InnovativeyoU",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "InnovativeyoU — Turn Ideas into Innovations",
    description:
      "Explore electronics, robotics and engineering projects with the power of AI.",
    images: ["/og-image.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`light ${plusJakartaSans.variable} ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className={`${plusJakartaSans.variable} ${inter.variable} antialiased`}
        style={
          {
            "--iyu-font-display": "var(--iyu-font-display)",
            "--iyu-font-body": "var(--iyu-font-body)",
            "--font-inter": "var(--iyu-font-body)",
            "--font-space-grotesk": "var(--iyu-font-display)",
          } as React.CSSProperties
        }
      >
        <ThemeProvider>
          <QueryProvider>
            <div className="iyu-page">
              <SvgSprite />
              <a className="iyu-skip-link" href="#main">
                Skip to content
              </a>
              <AppShell footer={<Footer />}>
                {children}
              </AppShell>
              <CartDrawer />
              <CompareTray />
              <Suspense fallback={null}>
                <FloatingAssistant />
              </Suspense>
              <CookieNotice />
              <Toaster />
            </div>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
