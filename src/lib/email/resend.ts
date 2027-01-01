import "server-only";
import { Resend } from "resend";
import { isEffectiveShopLive } from "@/lib/shop-mode.server";

function escapeHtml(raw: string): string {
  return raw
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export async function sendContactNotificationEmail({
  name,
  email,
  subject,
  message,
}: {
  name: string;
  email: string;
  subject: string;
  message: string;
}) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const to =
    process.env.SUPPORT_EMAIL?.trim() ||
    (process.env.ADMIN_EMAILS ?? "")
      .split(",")
      .map((e) => e.trim())
      .filter(Boolean)[0];

  if (!apiKey || !from || !to) {
    console.info(`[Email skipped] Contact message from ${email}: ${subject}`);
    return;
  }

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from,
      to,
      replyTo: email,
      subject: `[Contact] ${subject}`,
      html: `
        <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>New contact message</h2>
          <p><strong>From:</strong> ${escapeHtml(name)} (${escapeHtml(email)})</p>
          <p><strong>Subject:</strong> ${escapeHtml(subject)}</p>
          <hr />
          <p style="white-space: pre-wrap;">${escapeHtml(message)}</p>
        </div>
      `,
    });
  } catch (err) {
    console.error("Resend contact alert failed:", err instanceof Error ? err.message : err);
  }
}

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
