import { NextRequest, NextResponse } from "next/server";
import { db, dbReady, listings, pricePoints, products } from "@/lib/db";
import { normaliseUrl, scrapeUrl } from "@/lib/scrape";
import { loadProducts } from "@/lib/serialize";

export const maxDuration = 60;

export async function GET() {
  const all = await loadProducts();
  return NextResponse.json({ products: all });
}

/**
 * Create a product from a URL. Scrapes it immediately so the item arrives
 * with a name, image, price and its first price-history point.
 */
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const rawUrl = typeof body.url === "string" ? body.url : "";
  const url = normaliseUrl(rawUrl);
  if (!url) {
    return NextResponse.json({ error: "That doesn't look like a valid URL." }, { status: 400 });
  }

  await dbReady();

  // Prevent duplicate tracking of the same URL.
  const existing = await db.select().from(listings).all();
  if (existing.some((l) => l.url === url)) {
    return NextResponse.json({ error: "You're already tracking that URL." }, { status: 409 });
  }

  const result = await scrapeUrl(url);
  if (!result.ok) {
    const friendly: Record<string, string> = {
      unsupported: result.error,
      blocked: `${result.retailer.name} blocked the request. ${
        process.env.SCRAPER_API_KEY
          ? "Even the proxy was blocked — try again shortly."
          : "Add a free SCRAPER_API_KEY (see SETUP.md) to track this site."
      }`,
      parse_failed: `Fetched the page but couldn't find a price — ${result.error}`,
      http_error: `The page returned an error (${result.error}). Check the URL.`,
      fetch_failed: `Couldn't reach the site (${result.error}).`,
    };
    return NextResponse.json(
      { error: friendly[result.status] ?? result.error, status: result.status },
      { status: 422 }
    );
  }

  const now = new Date();
  const productId = crypto.randomUUID();
  const listingId = crypto.randomUUID();
  const name =
    (typeof body.name === "string" && body.name.trim()) ||
    result.product.title ||
    "Untitled item";

  const targetPrice =
    typeof body.targetPrice === "number" && body.targetPrice > 0 ? body.targetPrice : null;
  const dropAlertPercent =
    typeof body.dropAlertPercent === "number" && body.dropAlertPercent > 0
      ? body.dropAlertPercent
      : 10;
  const tags = Array.isArray(body.tags)
    ? JSON.stringify(body.tags.filter((t: unknown) => typeof t === "string").slice(0, 10))
    : "[]";

  await db.insert(products).values({
    id: productId,
    name: name.slice(0, 300),
    note: typeof body.note === "string" ? body.note.slice(0, 1000) : null,
    tags,
    targetPrice,
    dropAlertPercent,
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

  const [created] = await loadProducts([productId]);
  return NextResponse.json({ product: created }, { status: 201 });
}
