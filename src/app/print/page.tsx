import { redirect } from "next/navigation";
import { FEATURES } from "@/lib/flags";

export default function PrintPage() {
  if (!FEATURES.print3d) {
    redirect("/custom");
  }
  redirect("/custom/new?type=3d-print");
}
