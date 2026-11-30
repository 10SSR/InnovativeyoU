"use client";

import { FileDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadGstInvoicePdf, type InvoiceOrder } from "@/lib/payments/invoice";

export function DownloadInvoiceButton({
  order,
  gstin,
}: {
  order: InvoiceOrder;
  gstin?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => downloadGstInvoicePdf(order, gstin)}
    >
      <FileDown className="h-4 w-4" />
      Download GST Invoice (PDF)
    </Button>
  );
}
