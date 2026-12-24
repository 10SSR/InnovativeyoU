import type { Metadata } from "next";
import { Suspense } from "react";
import { CommunityProvider } from "@/components/community/community-context";
import { CommunityShell } from "@/components/community/community-shell";
import "./community.css";

export const metadata: Metadata = {
  title: {
    default: "Innovators Community",
    template: "%s | Innovators | InnovativeyoU",
  },
  description:
    "Share electronics and robotics builds, ask engineering questions, and connect with Indian makers.",
};

export default function CommunityLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <CommunityProvider>
      <Suspense fallback={<div className="iyu-comm-shell min-h-screen" />}>
        <CommunityShell>{children}</CommunityShell>
      </Suspense>
    </CommunityProvider>
  );
}
