import { NextResponse } from "next/server";
import { sendAlert } from "@/lib/notify";
import { telegramConfigured, getTelegramChatId } from "@/lib/notify/telegram";
import { discordConfigured } from "@/lib/notify/discord";
import { emailConfigured } from "@/lib/notify/email";

/** "Send test notification" button on the settings page. */
export async function POST() {
  if (!telegramConfigured() && !discordConfigured() && !emailConfigured()) {
    return NextResponse.json(
      { error: "No notification channel configured. Set TELEGRAM_BOT_TOKEN (see SETUP.md)." },
      { status: 400 }
    );
  }
  if (telegramConfigured() && !(await getTelegramChatId())) {
    return NextResponse.json(
      {
        error:
          "Telegram bot token is set, but I don't know your chat id yet. Message your bot once (or set TELEGRAM_CHAT_ID).",
      },
      { status: 400 }
    );
  }
  await sendAlert({
    kind: "test",
    html: "✅ <b>Wishlist Tracker</b> test notification — alerts are working!",
  });
  return NextResponse.json({ ok: true });
}
