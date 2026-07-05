import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, dbReady, products } from "@/lib/db";
import { loadProducts, loadPricePointsForProduct } from "@/lib/serialize";

export async function GET(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const [product] = await loadProducts([id]);
  if (!product) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const points = await loadPricePointsForProduct(id);
  return NextResponse.json({ product, points });
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await dbReady();
  const existing = await db.select().from(products).where(eq(products.id, id)).get();
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const body = await req.json().catch(() => ({}));
  const updates: Partial<typeof products.$inferInsert> = { updatedAt: new Date() };

  if (typeof body.name === "string" && body.name.trim()) updates.name = body.name.trim().slice(0, 300);
  if ("note" in body) updates.note = typeof body.note === "string" ? body.note.slice(0, 1000) : null;
  if ("targetPrice" in body) {
    updates.targetPrice =
      typeof body.targetPrice === "number" && body.targetPrice > 0 ? body.targetPrice : null;
  }
  if ("knownLowPrice" in body) {
    updates.knownLowPrice =
      typeof body.knownLowPrice === "number" && body.knownLowPrice > 0 ? body.knownLowPrice : null;
  }
  if (typeof body.dropAlertPercent === "number" && body.dropAlertPercent > 0) {
    updates.dropAlertPercent = Math.min(90, body.dropAlertPercent);
  }
  if (typeof body.archived === "boolean") updates.archived = body.archived;
  if (typeof body.paused === "boolean") updates.paused = body.paused;
  if (typeof body.purchased === "boolean") {
    updates.purchased = body.purchased;
    if (body.purchased) {
      updates.purchasedAt = new Date();
      updates.purchasedPrice =
        typeof body.purchasedPrice === "number" ? body.purchasedPrice : null;
    } else {
      updates.purchasedAt = null;
      updates.purchasedPrice = null;
    }
  }
  if (Array.isArray(body.tags)) {
    updates.tags = JSON.stringify(
      body.tags.filter((t: unknown) => typeof t === "string").slice(0, 10)
    );
  }

  await db.update(products).set(updates).where(eq(products.id, id));
  const [product] = await loadProducts([id]);
  return NextResponse.json({ product });
}

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await dbReady();
  await db.delete(products).where(eq(products.id, id));
  return NextResponse.json({ ok: true });
}
