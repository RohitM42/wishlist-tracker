import { NextResponse } from "next/server";
import { runAllChecks } from "@/lib/check";

export const maxDuration = 300;

/** Manual "refresh everything" from the UI. */
export async function POST() {
  const outcomes = await runAllChecks();
  return NextResponse.json({
    checked: outcomes.length,
    ok: outcomes.filter((o) => o.status === "ok").length,
    failed: outcomes.filter((o) => o.status !== "ok").length,
    alerts: outcomes.flatMap((o) => o.alerts),
    outcomes,
  });
}
