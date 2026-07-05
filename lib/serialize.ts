import { asc, eq, inArray } from "drizzle-orm";
import { db, dbReady, listings, pricePoints, products, type Listing, type Product } from "./db";
import { computeStats, type PriceStats } from "./stats";

export interface ListingView extends Omit<Listing, "createdAt" | "lastCheckedAt" | "lowestPriceAt"> {
  createdAt: string;
  lastCheckedAt: string | null;
  lowestPriceAt: string | null;
  stats: PriceStats;
  verified: boolean;
  /** Last 50 observed prices, oldest first — powers sparklines. */
  spark: number[];
}

export interface ProductView
  extends Omit<Product, "createdAt" | "updatedAt" | "purchasedAt" | "tags"> {
  createdAt: string;
  updatedAt: string;
  purchasedAt: string | null;
  tags: string[];
  listings: ListingView[];
  bestListingId: string | null;
  bestPrice: number | null;
  currency: string;
}

export async function loadProducts(ids?: string[]): Promise<ProductView[]> {
  await dbReady();
  const productRows = ids?.length
    ? await db.select().from(products).where(inArray(products.id, ids)).all()
    : await db.select().from(products).all();
  if (productRows.length === 0) return [];

  const listingRows = await db
    .select()
    .from(listings)
    .where(inArray(listings.productId, productRows.map((p) => p.id)))
    .all();

  const pointRows = listingRows.length
    ? await db
        .select()
        .from(pricePoints)
        .where(inArray(pricePoints.listingId, listingRows.map((l) => l.id)))
        .orderBy(asc(pricePoints.checkedAt))
        .all()
    : [];

  const pointsByListing = new Map<string, typeof pointRows>();
  for (const p of pointRows) {
    const arr = pointsByListing.get(p.listingId) ?? [];
    arr.push(p);
    pointsByListing.set(p.listingId, arr);
  }

  return productRows
    .map((p) => {
      const myListings = listingRows
        .filter((l) => l.productId === p.id)
        .map((l): ListingView => ({
          ...l,
          createdAt: l.createdAt.toISOString(),
          lastCheckedAt: l.lastCheckedAt?.toISOString() ?? null,
          lowestPriceAt: l.lowestPriceAt?.toISOString() ?? null,
          stats: computeStats(pointsByListing.get(l.id) ?? [], l.currentPrice),
          verified: !l.retailerId.startsWith("other:"),
          spark: (pointsByListing.get(l.id) ?? []).map((pt) => pt.price).slice(-50),
        }));

      const priced = myListings.filter((l) => l.currentPrice !== null);
      const best = priced.length
        ? priced.reduce((a, b) => (a.currentPrice! <= b.currentPrice! ? a : b))
        : null;

      let tags: string[] = [];
      try {
        tags = JSON.parse(p.tags);
      } catch {
        /* ignore */
      }

      return {
        ...p,
        tags,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
        purchasedAt: p.purchasedAt?.toISOString() ?? null,
        listings: myListings,
        bestListingId: best?.id ?? null,
        bestPrice: best?.currentPrice ?? null,
        currency: best?.currency ?? myListings[0]?.currency ?? "GBP",
      };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function loadPricePointsForProduct(productId: string) {
  await dbReady();
  const ls = await db.select().from(listings).where(eq(listings.productId, productId)).all();
  if (!ls.length) return [];
  const points = await db
    .select()
    .from(pricePoints)
    .where(inArray(pricePoints.listingId, ls.map((l) => l.id)))
    .orderBy(asc(pricePoints.checkedAt))
    .all();
  return points.map((pt) => ({
    listingId: pt.listingId,
    price: pt.price,
    availability: pt.availability,
    checkedAt: pt.checkedAt.toISOString(),
  }));
}
