import { NextResponse } from "next/server";
import { desc } from "drizzle-orm";
import { db, dbReady, notifications } from "@/lib/db";

export async function GET() {
  await dbReady();
  const rows = await db
    .select()
    .from(notifications)
    .orderBy(desc(notifications.createdAt))
    .limit(100)
    .all();
  return NextResponse.json({
    notifications: rows.map((n) => ({ ...n, createdAt: n.createdAt.toISOString() })),
  });
}
