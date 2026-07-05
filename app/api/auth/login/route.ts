import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE, isValidPassword, sessionToken } from "@/lib/auth";

export async function POST(req: NextRequest) {
  let password = "";
  try {
    const body = await req.json();
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    /* fall through */
  }

  if (!isValidPassword(password)) {
    // Small delay to blunt brute-force attempts.
    await new Promise((r) => setTimeout(r, 750));
    return NextResponse.json({ error: "Wrong password" }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await sessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 90,
    path: "/",
  });
  return res;
}
