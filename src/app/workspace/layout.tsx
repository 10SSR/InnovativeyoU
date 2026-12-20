import type { Metadata } from "next";
import { Rajdhani } from "next/font/google";
import "./workspace-theme.css";

const rajdhani = Rajdhani({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-rajdhani",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Workspace — Command Deck",
  description: "Hardware engineering workspace for planning, checks, wiring, code, and builds.",
};

export default function WorkspaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <div data-theme="workspace" className={`${rajdhani.variable} min-h-screen`}>
      {children}
    </div>
  );
}
