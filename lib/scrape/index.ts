import { fetchPage } from "./fetch";
import { parseProductPage, type ParsedProduct } from "./parse";
import { identifyRetailer, isBlockedDomain, type Retailer } from "../retailers";

export type ScrapeResult =
  | { ok: true; product: ParsedProduct; retailer: Retailer; strategy: string }
  | {
      ok: false;
      status: "blocked" | "http_error" | "fetch_failed" | "parse_failed" | "unsupported";
      error: string;
      retailer: Retailer;
    };

export function normaliseUrl(raw: string): string | null {
  let input = raw.trim();
  if (!/^https?:\/\//i.test(input)) input = `https://${input}`;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  // Strip tracking params to keep URLs stable.
  const junk = [
    "utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
    "gclid", "fbclid", "msclkid", "ref", "ref_", "tag", "ascsubtag", "th", "psc",
    "pd_rd_w", "pd_rd_r", "pf_rd_p", "pf_rd_r", "content-id", "sp_csd", "crid",
    "sprefix", "keywords", "qid", "sr", "dib", "dib_tag",
  ];
  for (const key of junk) url.searchParams.delete(key);

  // Canonicalise Amazon URLs to /dp/ASIN
  if (url.hostname.includes("amazon.")) {
    const m = url.pathname.match(/\/(?:dp|gp\/product)\/([A-Z0-9]{10})/i);
    if (m) return `${url.origin}/dp/${m[1].toUpperCase()}`;
  }

  url.hash = "";
  return url.toString();
}

export async function scrapeUrl(rawUrl: string): Promise<ScrapeResult> {
  const url = normaliseUrl(rawUrl) ?? rawUrl;
  const retailer = identifyRetailer(url);

  if (isBlockedDomain(url)) {
    return {
      ok: false,
      status: "unsupported",
      error: "Marketplace sites with third-party sellers (eBay, Temu, etc.) are not supported.",
      retailer,
    };
  }

  const fetched = await fetchPage(url);
  if (!fetched.ok) {
    return { ok: false, status: fetched.status, error: fetched.error, retailer };
  }

  const product = parseProductPage(fetched.html, url);
  if (!product || product.price === null) {
    return {
      ok: false,
      status: "parse_failed",
      error: "Could not find a price on the page. The site may render prices with JavaScript only.",
      retailer,
    };
  }

  return { ok: true, product, retailer, strategy: fetched.strategy };
}
