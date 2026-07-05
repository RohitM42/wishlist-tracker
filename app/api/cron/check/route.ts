import { NextRequest, NextResponse } from "next/server";
import { runAllChecks } from "@/lib/check";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

/**
 * Scheduled price check. Called by:
 *  - GitHub Actions every 6 hours (Authorization: Bearer CRON_SECRET)
 *  - Vercel Cron once a day as a backup (Vercel sets the same header)
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization");
  const provided = auth?.replace(/^Bearer\s+/i, "") ?? req.nextUrl.searchParams.get("secret");

  if (secret && provided !== secret) {
    return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  }

  const started = Date.now();
  const outcomes = await runAllChecks();
  return NextResponse.json({
    checked: outcomes.length,
    ok: outcomes.filter((o) => o.status === "ok").length,
    failed: outcomes.filter((o) => o.status !== "ok").length,
    alertsSent: outcomes.reduce((n, o) => n + o.alerts.length, 0),
    tookMs: Date.now() - started,
  });
}
