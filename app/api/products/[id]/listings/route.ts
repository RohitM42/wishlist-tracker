import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, dbReady, listings, pricePoints, products } from "@/lib/db";
import { normaliseUrl, scrapeUrl } from "@/lib/scrape";
import { loadProducts } from "@/lib/serialize";

export const maxDuration = 60;

/** Add another retailer's URL to an existing product (cross-seller comparison). */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await dbReady();
  const product = await db.select().from(products).where(eq(products.id, id)).get();
  if (!product) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const url = normaliseUrl(typeof body.url === "string" ? body.url : "");
  if (!url) return NextResponse.json({ error: "Invalid URL" }, { status: 400 });

  const all = await db.select().from(listings).all();
  if (all.some((l) => l.url === url)) {
    return NextResponse.json({ error: "You're already tracking that URL." }, { status: 409 });
  }

  const result = await scrapeUrl(url);
  if (!result.ok) {
    return NextResponse.json({ error: result.error, status: result.status }, { status: 422 });
  }

  const now = new Date();
  const listingId = crypto.randomUUID();
  await db.insert(listings).values({
    id: listingId,
    productId: id,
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

  const [updated] = await loadProducts([id]);
  return NextResponse.json({ product: updated }, { status: 201 });
}
