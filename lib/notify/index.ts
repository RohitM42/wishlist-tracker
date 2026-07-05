import { db, dbReady, notifications } from "../db";
import { sendTelegram, telegramConfigured } from "./telegram";
import { sendDiscord, discordConfigured } from "./discord";
import { sendEmail, emailConfigured } from "./email";

const EMAIL_SUBJECTS: Record<string, string> = {
  lowest_ever: "🏆 All-time low on your wishlist",
  target_hit: "🎯 Target price hit",
  big_drop: "📉 Price drop on your wishlist",
  back_in_stock: "📦 Back in stock",
  out_of_stock: "Item went out of stock",
  digest: "🗞 Your weekly wishlist digest",
  tracking_broken: "⚠️ Wishlist tracking trouble",
  test: "Wishlist Tracker test notification",
};

export type AlertKind =
  | "lowest_ever"
  | "target_hit"
  | "big_drop"
  | "back_in_stock"
  | "out_of_stock"
  | "digest"
  | "tracking_broken"
  | "test";

/** Strip HTML for the plain-text Discord copy. */
function toPlainText(html: string): string {
  return html
    .replace(/<a href="([^"]+)">([^<]*)<\/a>/g, "$2 ($1)")
    .replace(/<[^>]+>/g, "");
}

export async function sendAlert(params: {
  kind: AlertKind;
  html: string;
  productId?: string | null;
  listingId?: string | null;
  price?: number | null;
}): Promise<void> {
  const channels: string[] = [];
  if (telegramConfigured() && (await sendTelegram(params.html))) channels.push("telegram");
  if (discordConfigured() && (await sendDiscord(toPlainText(params.html)))) channels.push("discord");
  if (
    emailConfigured() &&
    (await sendEmail(EMAIL_SUBJECTS[params.kind] ?? "Wishlist Tracker alert", params.html))
  )
    channels.push("email");

  try {
    await dbReady();
    await db.insert(notifications).values({
      productId: params.productId ?? null,
      listingId: params.listingId ?? null,
      kind: params.kind,
      message: toPlainText(params.html).slice(0, 2000),
      price: params.price ?? null,
      channel: channels.length ? channels.join("+") : "none",
      createdAt: new Date(),
    });
  } catch {
    // Logging must never break alerting.
  }
}
