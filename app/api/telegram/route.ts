import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db, dbReady, listings, products } from "@/lib/db";
import { normaliseUrl } from "@/lib/scrape";
import { getTelegramChatId, saveTelegramChatId, sendTelegram } from "@/lib/notify/telegram";
import { formatPrice } from "@/lib/stats";

export const maxDuration = 60;

/**
 * Telegram bot webhook. Lets you drive the tracker from chat:
 *   - send any product URL       -> starts tracking it
 *   - /list                      -> current prices for everything
 *   - /help                      -> commands
 * The first message you send also teaches the app your chat id.
 *
 * Secured with the secret_token you pass to Telegram's setWebhook
 * (TELEGRAM_WEBHOOK_SECRET) — Telegram echoes it back in a header.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret && req.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const update = await req.json().catch(() => null);
  const message = update?.message;
  const chatId: string | undefined = message?.chat?.id?.toString();
  const text: string = typeof message?.text === "string" ? message.text.trim() : "";
  if (!chatId || !text) return NextResponse.json({ ok: true });

  // Learn / pin the chat id on first contact.
  const known = await getTelegramChatId();
  if (!known) {
    await saveTelegramChatId(chatId);
  } else if (known !== chatId) {
    // Ignore strangers who find the bot.
    return NextResponse.json({ ok: true });
  }

  if (text === "/start" || text === "/help") {
    await sendTelegram(
      [
        "👋 <b>Wishlist Tracker bot</b>",
        "Send me any product URL and I'll start tracking it.",
        "",
        "<b>Commands</b>",
        "/list — current prices for everything tracked",
        "/best — your wishlist ranked by deal score (what to buy today)",
        "/check — run a full price check right now",
        "/help — this message",
      ].join("\n"),
      { disablePreview: true }
    );
    return NextResponse.json({ ok: true });
  }

  if (text === "/list") {
    await dbReady();
    const rows = await db
      .select({ listing: listings, product: products })
      .from(listings)
      .innerJoin(products, eq(listings.productId, products.id))
      .where(and(eq(products.archived, false), eq(products.purchased, false)))
      .all();
    if (!rows.length) {
      await sendTelegram("Nothing tracked yet — send me a product URL to begin.");
      return NextResponse.json({ ok: true });
    }
    const lines = rows.map(({ listing, product }) => {
      const low =
        listing.lowestPrice !== null &&
        listing.currentPrice !== null &&
        listing.currentPrice <= listing.lowestPrice
          ? " 🏆"
          : "";
      return `• ${escapeHtml(product.name)} @ ${escapeHtml(listing.retailerName)}: <b>${formatPrice(
        listing.currentPrice,
        listing.currency
      )}</b>${low}`;
    });
    await sendTelegram(lines.join("\n"), { disablePreview: true });
    return NextResponse.json({ ok: true });
  }

  if (text === "/check") {
    await sendTelegram("⏳ Checking every listing now — I'll report back…", { disablePreview: true });
    const { runAllChecks } = await import("@/lib/check");
    const outcomes = await runAllChecks();
    const failed = outcomes.filter((o) => o.status !== "ok");
    const alerts = outcomes.reduce((n, o) => n + o.alerts.length, 0);
    await sendTelegram(
      `✅ Checked ${outcomes.length} listing(s) · ${alerts} alert(s) fired${
        failed.length ? ` · ${failed.length} failed (${failed.map((f) => f.retailer).join(", ")})` : ""
      }`,
      { disablePreview: true }
    );
    return NextResponse.json({ ok: true });
  }

  if (text === "/best") {
    const { loadProducts } = await import("@/lib/serialize");
    const all = (await loadProducts()).filter((p) => !p.archived && !p.purchased);
    const ranked = all
      .map((p) => {
        const best = p.listings.find((l) => l.id === p.bestListingId) ?? p.listings[0];
        return { p, best, score: best?.stats.dealScore ?? null };
      })
      .filter((x) => x.best && x.p.bestPrice !== null)
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1))
      .slice(0, 10);
    if (!ranked.length) {
      await sendTelegram("Nothing tracked (or no prices yet). Send me a URL!");
      return NextResponse.json({ ok: true });
    }
    const lines = ranked.map(({ p, best, score }, i) => {
      const flag =
        best!.lowestPrice !== null && best!.currentPrice !== null && best!.currentPrice <= best!.lowestPrice
          ? " 🏆"
          : "";
      return `${i + 1}. ${escapeHtml(p.name.slice(0, 60))} — <b>${formatPrice(
        p.bestPrice,
        p.currency
      )}</b>${score !== null ? ` (deal ${score}/100)` : ""}${flag}`;
    });
    await sendTelegram(`🛒 <b>Best deals on your wishlist right now</b>\n${lines.join("\n")}`, {
      disablePreview: true,
    });
    return NextResponse.json({ ok: true });
  }

  // Otherwise: treat the message as a URL to track.
  const urlMatch = text.match(/https?:\/\/\S+/i) ?? (text.includes(".") ? [text] : null);
  if (!urlMatch) {
    await sendTelegram("Send me a product URL to track, or /help for commands.");
    return NextResponse.json({ ok: true });
  }
  const url = normaliseUrl(urlMatch[0]);
  if (!url) {
    await sendTelegram("That doesn't look like a valid URL, sorry.");
    return NextResponse.json({ ok: true });
  }

  await sendTelegram("🔍 On it — checking that page…", { disablePreview: true });

  // Reuse the products API logic by calling our own creation endpoint internally.
  const { scrapeUrl } = await import("@/lib/scrape");
  const { pricePoints } = await import("@/lib/db");
  await dbReady();

  const existing = await db.select().from(listings).all();
  if (existing.some((l) => l.url === url)) {
    await sendTelegram("You're already tracking that URL 👍", { disablePreview: true });
    return NextResponse.json({ ok: true });
  }

  const result = await scrapeUrl(url);
  if (!result.ok) {
    await sendTelegram(`❌ Couldn't track that: ${escapeHtml(result.error)}`, {
      disablePreview: true,
    });
    return NextResponse.json({ ok: true });
  }

  const now = new Date();
  const productId = crypto.randomUUID();
  const listingId = crypto.randomUUID();
  await db.insert(products).values({
    id: productId,
    name: (result.product.title ?? "Untitled item").slice(0, 300),
    createdAt: now,
    updatedAt: now,
  });
  await db.insert(listings).values({
    id: listingId,
    productId,
    url,
    retailerId: result.retailer.id,
    retailerName: result.retailer.name,
    title: result.product.title,
    imageUrl: result.product.imageUrl,
    currency: result.product.currency ?? "GBP",
    currentPrice: result.product.price,
    lowestPrice: result.product.price,
    lowestPriceAt: now,
    highestPrice: result.product.price,
    availability: result.product.availability,
    lastCheckedAt: now,
    lastStatus: "ok",
    createdAt: now,
  });
  await db.insert(pricePoints).values({
    listingId,
    price: result.product.price!,
    availability: result.product.availability,
    checkedAt: now,
  });

  await sendTelegram(
    `✅ Now tracking <b>${escapeHtml(result.product.title ?? "item")}</b> at ${escapeHtml(
      result.retailer.name
    )} — currently <b>${formatPrice(result.product.price, result.product.currency ?? "GBP")}</b>.`,
    { disablePreview: true }
  );
  return NextResponse.json({ ok: true });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
