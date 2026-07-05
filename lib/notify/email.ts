/**
 * Optional email notifier via Resend (free tier: 100 emails/day).
 * Set RESEND_API_KEY + ALERT_EMAIL_TO (and optionally ALERT_EMAIL_FROM).
 */

export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_TO);
}

export async function sendEmail(subject: string, html: string): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.ALERT_EMAIL_TO;
  if (!apiKey || !to) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.ALERT_EMAIL_FROM ?? "Wishlist Tracker <onboarding@resend.dev>",
        to: [to],
        subject,
        html: `<div style="font-family:system-ui,sans-serif;font-size:15px;line-height:1.6;color:#111">${html.replace(
          /\n/g,
          "<br>"
        )}</div>`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
