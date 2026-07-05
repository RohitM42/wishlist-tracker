import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, dbReady, listings, products } from "@/lib/db";
import { discoverListings, discoveryConfigured } from "@/lib/discover";

export const maxDuration = 30;

/** Suggest the same product at other trusted retailers (user confirms before tracking). */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await dbReady();

  if (!discoveryConfigured()) {
    return NextResponse.json(
      { error: "Set GOOGLE_CSE_KEY and GOOGLE_CSE_ID to enable discovery (see SETUP.md)." },
      { status: 400 }
    );
  }

  const product = await db.select().from(products).where(eq(products.id, id)).get();
  if (!product) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const existing = await db.select().from(listings).where(eq(listings.productId, id)).all();
  const excludeIds = existing.map((l) => l.retailerId);

  try {
    const candidates = await discoverListings(product.name, excludeIds);
    return NextResponse.json({ candidates });
  } catch (err) {
    return NextResponse.json({ error: String(err instanceof Error ? err.message : err) }, { status: 502 });
  }
}
