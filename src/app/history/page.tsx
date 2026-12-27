import type { Metadata } from "next";
import { AllHistoryClient } from "@/components/history/all-history-client";

export const metadata: Metadata = {
  title: "All History — InnovativeyoU",
  description: "Reopen your saved designs, circuits, PCBs, guides, reports, and Ask IU chats.",
};

export default function AllHistoryPage() {
  return <AllHistoryClient />;
}
