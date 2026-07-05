import { db, dbReady, settings } from "../db";
import { eq } from "drizzle-orm";

/**
 * Telegram notifier. Needs TELEGRAM_BOT_TOKEN.
 * Chat id comes from TELEGRAM_CHAT_ID, or is learned automatically the first
 * time you message your bot (via the /api/telegram webhook).
 */

export async function getTelegramChatId(): Promise<string | null> {
  if (process.env.TELEGRAM_CHAT_ID) return process.env.TELEGRAM_CHAT_ID;
  try {
    await dbReady();
    const row = await db.select().from(settings).where(eq(settings.key, "telegram_chat_id")).get();
    return row?.value ?? null;
  } catch {
    return null;
  }
}

export async function saveTelegramChatId(chatId: string): Promise<void> {
  await dbReady();
  await db
    .insert(settings)
    .values({ key: "telegram_chat_id", value: chatId })
    .onConflictDoUpdate({ target: settings.key, set: { value: chatId } });
}

export function telegramConfigured(): boolean {
  return Boolean(process.env.TELEGRAM_BOT_TOKEN);
}

export async function sendTelegram(
  text: string,
  opts: { disablePreview?: boolean } = {}
): Promise<boolean> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  const chatId = await getTelegramChatId();
  if (!chatId) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML",
        link_preview_options: { is_disabled: opts.disablePreview ?? false },
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
