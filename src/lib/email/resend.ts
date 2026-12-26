import "server-only";
import { Resend } from "resend";
import { isEffectiveShopLive } from "@/lib/shop-mode.server";

export async function sendOrderConfirmationEmail({
  to,
  orderNumber,
  totalInr,
}: {
  to: string;
  orderNumber: string;
  totalInr: string;
}) {
  if (!(await isEffectiveShopLive())) {
    console.info(`[Email disabled: shop_not_live] Order ${orderNumber} confirmation skipped`);
    return;
  }
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!apiKey || !from) {
    console.info(`[Email skipped] Order ${orderNumber} confirmation for ${to}`);
    return;
  }

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from,
      to,
      subject: `InnovativeyoU Order Confirmed: ${orderNumber}`,
      html: `
        <div style="font-family: Inter, sans-serif; max-width: 560px; margin: 0 auto;">
          <h2>Thank you for your order!</h2>
          <p>Your order <strong>${orderNumber}</strong> for <strong>${totalInr}</strong> has been confirmed.</p>
          <p>You can view your order status and download your GST invoice anytime from your InnovativeyoU account.</p>
          <p style="color: #64748b; font-size: 12px;">InnovativeyoU — Idea to working prototype</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Resend email failed:", err instanceof Error ? err.message : err);
  }
}
