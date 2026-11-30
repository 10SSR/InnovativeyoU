"use client";

import { jsPDF } from "jspdf";
import { formatINR } from "@/lib/utils/format";

export interface InvoiceOrder {
  order_number: string;
  created_at: string;
  subtotal_paise: number;
  discount_paise: number;
  gst_paise: number;
  shipping_paise: number;
  total_paise: number;
  payment_status: string;
  shipping_address: {
    name: string;
    line1: string;
    line2?: string | null;
    city: string;
    state: string;
    pincode: string;
    phone: string;
  };
  order_items: {
    name_snapshot: string;
    sku_snapshot: string;
    price_paise_snapshot: number;
    gst_rate_snapshot: number;
    quantity: number;
  }[];
}

export function downloadGstInvoicePdf(order: InvoiceOrder, gstin = "29AABCI0000A1Z5 (Placeholder)") {
  const doc = new jsPDF();
  let y = 20;

  doc.setFontSize(18);
  doc.text("InnovativeyoU — Tax Invoice", 14, y);
  y += 8;
  doc.setFontSize(10);
  doc.text(`GSTIN: ${gstin}`, 14, y);
  y += 5;
  doc.text(`Invoice / Order #: ${order.order_number}`, 14, y);
  y += 5;
  doc.text(`Date: ${new Date(order.created_at).toLocaleDateString("en-IN")}`, 14, y);
  y += 5;
  doc.text(`Payment Status: ${order.payment_status.toUpperCase()}`, 14, y);

  y += 10;
  doc.setFontSize(11);
  doc.text("Bill / Ship To:", 14, y);
  y += 5;
  doc.setFontSize(10);
  const addr = order.shipping_address;
  doc.text(addr.name, 14, y);
  y += 5;
  doc.text(`${addr.line1}${addr.line2 ? `, ${addr.line2}` : ""}`, 14, y);
  y += 5;
  doc.text(`${addr.city}, ${addr.state} - ${addr.pincode} | Ph: ${addr.phone}`, 14, y);

  y += 12;
  doc.setFontSize(10);
  doc.text("Item", 14, y);
  doc.text("Qty", 120, y);
  doc.text("GST%", 140, y);
  doc.text("Total", 170, y);
  y += 3;
  doc.line(14, y, 196, y);
  y += 6;

  for (const item of order.order_items) {
    doc.text(`${item.name_snapshot.slice(0, 46)} (${item.sku_snapshot})`, 14, y);
    doc.text(String(item.quantity), 120, y);
    doc.text(`${item.gst_rate_snapshot}%`, 140, y);
    doc.text(formatINR(item.price_paise_snapshot * item.quantity), 170, y);
    y += 7;
    if (y > 265) {
      doc.addPage();
      y = 20;
    }
  }

  y += 4;
  doc.line(14, y, 196, y);
  y += 8;
  doc.text(`Subtotal (incl. GST): ${formatINR(order.subtotal_paise)}`, 130, y);
  y += 6;
  if (order.discount_paise > 0) {
    doc.text(`Discount: -${formatINR(order.discount_paise)}`, 130, y);
    y += 6;
  }
  doc.text(`Included GST: ${formatINR(order.gst_paise)}`, 130, y);
  y += 6;
  doc.text(`Shipping: ${order.shipping_paise === 0 ? "FREE" : formatINR(order.shipping_paise)}`, 130, y);
  y += 7;
  doc.setFontSize(12);
  doc.text(`Grand Total: ${formatINR(order.total_paise)}`, 130, y);

  doc.save(`InnovativeyoU-Invoice-${order.order_number}.pdf`);
}
