import { NextResponse } from "next/server";
import { getTelegramChatId, telegramConfigured } from "@/lib/notify/telegram";
import { discordConfigured } from "@/lib/notify/discord";
import { emailConfigured } from "@/lib/notify/email";
import { authEnabled } from "@/lib/auth";
import { discoveryConfigured } from "@/lib/discover";

/** Configuration health — powers the settings page checklist. */
export async function GET() {
  return NextResponse.json({
    telegram: {
      configured: telegramConfigured(),
      chatIdKnown: Boolean(await getTelegramChatId()),
    },
    discord: { configured: discordConfigured() },
    email: { configured: emailConfigured() },
    scraperApi: { configured: Boolean(process.env.SCRAPER_API_KEY) },
    discovery: { configured: discoveryConfigured() },
    turso: { configured: Boolean(process.env.TURSO_DATABASE_URL) },
    cronSecret: { configured: Boolean(process.env.CRON_SECRET) },
    auth: { enabled: authEnabled() },
  });
}
