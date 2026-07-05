import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, dbReady, listings, products } from "@/lib/db";
import { checkListing } from "@/lib/check";
import { loadProducts } from "@/lib/serialize";

export const maxDuration = 60;

/** Manual "check now" for a single listing. */
export async function POST(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await dbReady();
  const listing = await db.select().from(listings).where(eq(listings.id, id)).get();
  if (!listing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const product = await db.select().from(products).where(eq(products.id, listing.productId)).get();
  if (!product) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const outcome = await checkListing(listing, product);
  const [updated] = await loadProducts([product.id]);
  return NextResponse.json({ outcome, product: updated });
}
