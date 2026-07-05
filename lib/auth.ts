/**
 * Single-password auth using Web Crypto (works in both Node and Edge runtimes).
 * If APP_PASSWORD is not set, auth is disabled (handy for local dev).
 */

export const SESSION_COOKIE = "wt_session";

function secretMaterial(): string {
  return `${process.env.APP_PASSWORD ?? ""}::${process.env.APP_SECRET ?? "wishlist-tracker"}`;
}

export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

export async function sessionToken(): Promise<string> {
  const data = new TextEncoder().encode(`session-v1::${secretMaterial()}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return bufferToHex(digest);
}

function bufferToHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function isValidSession(cookieValue: string | undefined): Promise<boolean> {
  if (!authEnabled()) return true;
  if (!cookieValue) return false;
  const expected = await sessionToken();
  return timingSafeEqualHex(cookieValue, expected);
}

export function isValidPassword(password: string): boolean {
  const expected = process.env.APP_PASSWORD;
  if (!expected) return true;
  return timingSafeEqualStr(password, expected);
}

function timingSafeEqualHex(a: string, b: string): boolean {
  return timingSafeEqualStr(a, b);
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
