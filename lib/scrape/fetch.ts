/**
 * Multi-strategy page fetcher.
 *
 * Strategy 1: direct fetch with realistic browser headers (free, unlimited).
 * Strategy 2: ScraperAPI proxy (free tier ~1,000 credits/month) — only used
 *             when a SCRAPER_API_KEY is configured and the direct fetch was
 *             blocked or bot-walled. Amazon requires this in practice when
 *             fetching from datacenter IPs.
 */

export type FetchOutcome =
  | { ok: true; html: string; strategy: "direct" | "scraperapi" }
  | { ok: false; status: "blocked" | "http_error" | "fetch_failed"; error: string };

const BROWSER_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept:
    "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
  "Accept-Language": "en-GB,en;q=0.9",
  "Cache-Control": "no-cache",
  Pragma: "no-cache",
  "Sec-Ch-Ua": '"Google Chrome";v="131", "Chromium";v="131", "Not_A Brand";v="24"',
  "Sec-Ch-Ua-Mobile": "?0",
  "Sec-Ch-Ua-Platform": '"Windows"',
  "Sec-Fetch-Dest": "document",
  "Sec-Fetch-Mode": "navigate",
  "Sec-Fetch-Site": "none",
  "Sec-Fetch-User": "?1",
  "Upgrade-Insecure-Requests": "1",
};

const BOT_WALL_MARKERS = [
  "captcha",
  "robot check",
  "automated access",
  "are you a human",
  "access denied",
  "verify you are human",
  "pardon our interruption",
  "unusual traffic",
  "px-captcha",
  "datadome",
];

function looksLikeBotWall(html: string): boolean {
  if (html.length < 3500) {
    const lower = html.toLowerCase();
    return BOT_WALL_MARKERS.some((m) => lower.includes(m)) || html.length < 800;
  }
  const head = html.slice(0, 6000).toLowerCase();
  return BOT_WALL_MARKERS.some((m) => head.includes(m));
}

async function fetchWithTimeout(url: string, init: RequestInit, ms: number): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal, redirect: "follow" });
  } finally {
    clearTimeout(timer);
  }
}

async function directFetch(url: string): Promise<FetchOutcome> {
  try {
    const res = await fetchWithTimeout(url, { headers: BROWSER_HEADERS }, 20000);
    if (res.status === 403 || res.status === 429 || res.status === 503) {
      return { ok: false, status: "blocked", error: `HTTP ${res.status} (bot protection)` };
    }
    if (!res.ok) {
      return { ok: false, status: "http_error", error: `HTTP ${res.status}` };
    }
    const html = await res.text();
    if (looksLikeBotWall(html)) {
      return { ok: false, status: "blocked", error: "Bot wall / captcha page detected" };
    }
    return { ok: true, html, strategy: "direct" };
  } catch (err) {
    return {
      ok: false,
      status: "fetch_failed",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

async function scraperApiFetch(url: string, apiKey: string): Promise<FetchOutcome> {
  try {
    const proxied = `https://api.scraperapi.com/?api_key=${encodeURIComponent(
      apiKey
    )}&country_code=uk&url=${encodeURIComponent(url)}`;
    const res = await fetchWithTimeout(proxied, {}, 70000); // ScraperAPI can be slow
    if (!res.ok) {
      return { ok: false, status: "http_error", error: `ScraperAPI HTTP ${res.status}` };
    }
    const html = await res.text();
    if (looksLikeBotWall(html)) {
      return { ok: false, status: "blocked", error: "Bot wall even via proxy" };
    }
    return { ok: true, html, strategy: "scraperapi" };
  } catch (err) {
    return {
      ok: false,
      status: "fetch_failed",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Hosts that essentially always bot-wall datacenter IPs — go straight to proxy if available. */
const PROXY_FIRST_HOSTS = ["amazon.co.uk", "amazon.com", "currys.co.uk", "very.co.uk"];

function isProxyFirst(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return PROXY_FIRST_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export async function fetchPage(url: string): Promise<FetchOutcome> {
  const apiKey = process.env.SCRAPER_API_KEY;

  if (apiKey && isProxyFirst(url)) {
    const viaProxy = await scraperApiFetch(url, apiKey);
    if (viaProxy.ok) return viaProxy;
    // proxy failed — still try direct, it occasionally works
    return directFetch(url);
  }

  const direct = await directFetch(url);
  if (direct.ok) return direct;
  if (apiKey && direct.status === "blocked") {
    return scraperApiFetch(url, apiKey);
  }
  return direct;
}
