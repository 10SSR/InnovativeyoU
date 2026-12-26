import type { Metadata } from "next";
import { Suspense } from "react";
import { getSiteUrl } from "@/lib/site-url";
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
import { ShopModeProvider } from "@/components/shop/shop-mode-provider";
import { getEffectiveShopMode } from "@/lib/shop-mode.server";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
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
  metadataBase: new URL(getSiteUrl()),
  manifest: "/site.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico?v=2", sizes: "any" },
      { url: "/favicon-32.png?v=2", type: "image/png", sizes: "32x32" },
      { url: "/favicon-16.png?v=2", type: "image/png", sizes: "16x16" },
      { url: "/images/brand-mark.png?v=2", type: "image/png", sizes: "180x180" },
    ],
    apple: [{ url: "/apple-touch-icon.png?v=2", sizes: "180x180", type: "image/png" }],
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

const COLOR_SCHEME_INIT_SCRIPT = `(function(){try{var c=document.cookie.match(/(?:^|;\\s*)iyu-color-scheme=([^;]+)/);var p=c?decodeURIComponent(c[1]):null;if(p!=='light'&&p!=='dark'&&p!=='system'){var s=localStorage.getItem('iyu-color-scheme')||localStorage.getItem('iyou-theme');if(s==='light'||s==='dark'||s==='system'){p=s;}}var r=(p==='light'||p==='dark')?p:(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');var d=document.documentElement;d.setAttribute('data-color-scheme',r);d.classList.remove('light','dark');d.classList.add(r);var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',r==='dark'?'#000000':'#e9edf5');}catch(e){}})();`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const shopMode = await getEffectiveShopMode();
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} ${inter.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#e9edf5" />
        <script dangerouslySetInnerHTML={{ __html: COLOR_SCHEME_INIT_SCRIPT }} />
      </head>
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
            <ShopModeProvider initialMode={shopMode}>
              <div className="iyu-page">
                <SvgSprite />
                <a className="iyu-skip-link" href="#main">
                  Skip to content
                </a>
                <AppShell footer={<Footer />}>
                  {children}
                </AppShell>
                {shopMode === "live" && <CartDrawer />}
                <CompareTray />
                <Suspense fallback={null}>
                  <FloatingAssistant />
                </Suspense>
                <CookieNotice />
                <Toaster />
              </div>
            </ShopModeProvider>
          </QueryProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
