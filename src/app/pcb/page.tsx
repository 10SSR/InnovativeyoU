import { notFound, redirect } from "next/navigation";
import { FEATURES } from "@/lib/flags";

export default function PcbPage() {
  if (!FEATURES.customPcb) {
    notFound();
  }
  redirect("/custom/new?type=custom-pcb");
}
