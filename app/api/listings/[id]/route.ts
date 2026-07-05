import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db, dbReady, listings } from "@/lib/db";

export async function DELETE(_req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  await dbReady();
  await db.delete(listings).where(eq(listings.id, id));
  return NextResponse.json({ ok: true });
}
