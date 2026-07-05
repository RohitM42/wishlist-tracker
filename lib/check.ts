import { and, asc, eq, gte } from "drizzle-orm";
import { db, dbReady, listings, pricePoints, products, settings, type Listing, type Product } from "./db";
import { scrapeUrl } from "./scrape";
import { sendAlert } from "./notify";
import { computeStats, formatPrice, percentChange } from "./stats";

const BROKEN_ALERT_AFTER_FAILURES = 5;
/** Record a price point even when unchanged if the last one is older than this (keeps charts alive). */
const HEARTBEAT_MS = 20 * 3600 * 1000;

export interface CheckOutcome {
  listingId: string;
  productName: string;
  retailer: string;
  status: string;
  price?: number;
  previous?: number | null;
  alerts: string[];
  error?: string;
}

/** Check one listing: scrape, persist, detect deals, alert. */
export async function checkListing(listing: Listing, product: Product): Promise<CheckOutcome> {
  await dbReady();
  const outcome: CheckOutcome = {
    listingId: listing.id,
    productName: product.name,
    retailer: listing.retailerName,
    status: "ok",
    alerts: [],
  };

  const result = await scrapeUrl(listing.url);
  const now = new Date();

  if (!result.ok) {
    const failures = listing.consecutiveFailures + 1;
    await db
      .update(listings)
      .set({
        lastCheckedAt: now,
        lastStatus: result.status,
        lastError: result.error.slice(0, 500),
        consecutiveFailures: failures,
      })
      .where(eq(listings.id, listing.id));

    if (failures === BROKEN_ALERT_AFTER_FAILURES) {
      await sendAlert({
        kind: "tracking_broken",
        html: `⚠️ <b>Tracking trouble</b>\n${escapeHtml(product.name)} at ${escapeHtml(
          listing.retailerName
        )} has failed ${failures} checks in a row (${escapeHtml(
          result.error
        )}).\n<a href="${listing.url}">Open listing</a>`,
        productId: product.id,
        listingId: listing.id,
      });
      outcome.alerts.push("tracking_broken");
    }
    outcome.status = result.status;
    outcome.error = result.error;
    return outcome;
  }

  const { price, availability, title, imageUrl, currency } = result.product;
  const newPrice = price!;
  const prevPrice = listing.currentPrice;
  const prevAvailability = listing.availability;
  const prevLowest = listing.lowestPrice;

  // History for stats context in messages.
  const history = await db
    .select()
    .from(pricePoints)
    .where(eq(pricePoints.listingId, listing.id))
    .orderBy(asc(pricePoints.checkedAt))
    .all();

  // Persist a price point when the price changed or on a heartbeat interval.
  const lastPoint = history[history.length - 1];
  const shouldRecord =
    !lastPoint ||
    lastPoint.price !== newPrice ||
    now.getTime() - lastPoint.checkedAt.getTime() > HEARTBEAT_MS;
  if (shouldRecord) {
    await db.insert(pricePoints).values({
      listingId: listing.id,
      price: newPrice,
      availability,
      checkedAt: now,
    });
  }

  const isNewLowest = prevLowest === null || newPrice < prevLowest;
  await db
    .update(listings)
    .set({
      currentPrice: newPrice,
      previousPrice: prevPrice ?? null,
      lowestPrice: isNewLowest ? newPrice : prevLowest,
      lowestPriceAt: isNewLowest ? now : listing.lowestPriceAt,
      highestPrice:
        listing.highestPrice === null || newPrice > listing.highestPrice
          ? newPrice
          : listing.highestPrice,
      availability,
      currency: currency ?? listing.currency,
      title: listing.title ?? title,
      imageUrl: listing.imageUrl ?? imageUrl,
      lastCheckedAt: now,
      lastStatus: "ok",
      lastError: null,
      consecutiveFailures: 0,
    })
    .where(eq(listings.id, listing.id));

  outcome.price = newPrice;
  outcome.previous = prevPrice;

  /* ------------------------------ deal detection ----------------------------- */

  const reasons: string[] = [];
  const kindPriority: string[] = [];

  // Target price crossed downwards.
  if (
    product.targetPrice !== null &&
    newPrice <= product.targetPrice &&
    (prevPrice === null || prevPrice > product.targetPrice)
  ) {
    reasons.push(`🎯 Hit your target of ${formatPrice(product.targetPrice, listing.currency)}`);
    kindPriority.push("target_hit");
  }

  // New lowest ever (needs at least one previous observation to be meaningful).
  if (prevLowest !== null && newPrice < prevLowest) {
    let line = `🏆 Lowest price ever recorded (previous low ${formatPrice(prevLowest, listing.currency)})`;
    // Compare against a user-noted pre-tracking low, if one was set.
    if (product.knownLowPrice !== null) {
      line +=
        newPrice <= product.knownLowPrice
          ? ` — beats your noted past low of ${formatPrice(product.knownLowPrice, listing.currency)}!`
          : ` — still above your noted past low of ${formatPrice(product.knownLowPrice, listing.currency)}`;
    }
    reasons.push(line);
    kindPriority.push("lowest_ever");
  }

  // Significant drop vs previous price.
  if (prevPrice !== null && prevPrice > newPrice) {
    const dropPct = ((prevPrice - newPrice) / prevPrice) * 100;
    if (dropPct >= product.dropAlertPercent) {
      reasons.push(`📉 Down ${dropPct.toFixed(1)}% since last check`);
      if (!kindPriority.length) kindPriority.push("big_drop");
    }
  }

  // Stock transitions.
  if (prevAvailability === "out_of_stock" && availability === "in_stock") {
    reasons.push("📦 Back in stock");
    if (!kindPriority.length) kindPriority.push("back_in_stock");
  } else if (prevAvailability === "in_stock" && availability === "out_of_stock") {
    await sendAlert({
      kind: "out_of_stock",
      html: `😶 <b>${escapeHtml(product.name)}</b> just went <b>out of stock</b> at ${escapeHtml(
        listing.retailerName
      )} (was ${formatPrice(newPrice, listing.currency)}).\n<a href="${listing.url}">Open listing</a>`,
      productId: product.id,
      listingId: listing.id,
      price: newPrice,
    });
    outcome.alerts.push("out_of_stock");
  }

  if (reasons.length > 0 && !product.paused) {
    const statsNow = computeStats(history, newPrice);
    const contextBits: string[] = [];
    if (statsNow.average90d !== null && statsNow.average90d !== newPrice) {
      const vsAvg = percentChange(statsNow.average90d, newPrice);
      contextBits.push(`${vsAvg < 0 ? "" : "+"}${vsAvg}% vs 90-day average (${formatPrice(statsNow.average90d, listing.currency)})`);
    }
    if (statsNow.lowest !== null) {
      contextBits.push(`all-time low ${formatPrice(Math.min(statsNow.lowest, newPrice), listing.currency)}`);
    }

    const changeLine =
      prevPrice !== null && prevPrice !== newPrice
        ? `${formatPrice(prevPrice, listing.currency)} → <b>${formatPrice(newPrice, listing.currency)}</b>`
        : `<b>${formatPrice(newPrice, listing.currency)}</b>`;

    const html = [
      `🔔 <b>${escapeHtml(product.name)}</b> @ ${escapeHtml(listing.retailerName)}`,
      changeLine,
      ...reasons,
      contextBits.length ? `<i>${contextBits.join(" · ")}</i>` : null,
      `<a href="${listing.url}">Open listing</a>`,
    ]
      .filter(Boolean)
      .join("\n");

    await sendAlert({
      kind: (kindPriority[0] as "target_hit") ?? "big_drop",
      html,
      productId: product.id,
      listingId: listing.id,
      price: newPrice,
    });
    outcome.alerts.push(...kindPriority);
  }

  return outcome;
}

/** Check every active listing (used by cron + "check all now"). */
export async function runAllChecks(): Promise<CheckOutcome[]> {
  await dbReady();
  const rows = await db
    .select({ listing: listings, product: products })
    .from(listings)
    .innerJoin(products, eq(listings.productId, products.id))
    .where(and(eq(products.archived, false), eq(products.purchased, false)))
    .all();

  const outcomes: CheckOutcome[] = [];
  // Sequential with a small gap — kinder to sites and to free proxy credits.
  for (const { listing, product } of rows) {
    if (product.paused) continue;
    // Backoff: persistently broken listings get retried only once a day.
    if (
      listing.consecutiveFailures >= 10 &&
      listing.lastCheckedAt !== null &&
      Date.now() - listing.lastCheckedAt.getTime() < 24 * 3600 * 1000
    )
      continue;
    outcomes.push(await checkListing(listing, product));
    await sleep(400);
  }

  await maybeSendWeeklyDigest();
  return outcomes;
}

/* ------------------------------- weekly digest ------------------------------ */

async function maybeSendWeeklyDigest(): Promise<void> {
  await dbReady();
  const now = new Date();
  if (now.getUTCDay() !== 0) return; // Sundays only
  const row = await db.select().from(settings).where(eq(settings.key, "last_digest_at")).get();
  const last = row ? Number(row.value) : 0;
  if (now.getTime() - last < 6 * 24 * 3600 * 1000) return;

  const rows = await db
    .select({ listing: listings, product: products })
    .from(listings)
    .innerJoin(products, eq(listings.productId, products.id))
    .where(and(eq(products.archived, false), eq(products.purchased, false)))
    .all();
  if (rows.length === 0) return;

  const weekAgo = new Date(now.getTime() - 7 * 24 * 3600 * 1000);
  const lines: string[] = [];
  for (const { listing, product } of rows) {
    if (listing.currentPrice === null) continue;
    const weekPoints = await db
      .select()
      .from(pricePoints)
      .where(and(eq(pricePoints.listingId, listing.id), gte(pricePoints.checkedAt, weekAgo)))
      .orderBy(asc(pricePoints.checkedAt))
      .all();
    const first = weekPoints[0]?.price;
    const change =
      first && first !== listing.currentPrice
        ? ` (${percentChange(first, listing.currentPrice) < 0 ? "" : "+"}${percentChange(first, listing.currentPrice)}% this week)`
        : "";
    const lowFlag =
      listing.lowestPrice !== null && listing.currentPrice <= listing.lowestPrice ? " 🏆 at all-time low" : "";
    lines.push(
      `• ${escapeHtml(product.name)} @ ${escapeHtml(listing.retailerName)}: <b>${formatPrice(
        listing.currentPrice,
        listing.currency
      )}</b>${change}${lowFlag}`
    );
  }
  if (!lines.length) return;

  await sendAlert({
    kind: "digest",
    html: `🗞 <b>Weekly wishlist digest</b>\n${lines.join("\n")}`,
  });

  await db
    .insert(settings)
    .values({ key: "last_digest_at", value: String(now.getTime()) })
    .onConflictDoUpdate({ target: settings.key, set: { value: String(now.getTime()) } });
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
