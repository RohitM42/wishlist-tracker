import * as cheerio from "cheerio";
import type { CheerioAPI } from "cheerio";

export interface ParsedProduct {
  title: string | null;
  price: number | null;
  currency: string | null;
  imageUrl: string | null;
  availability: "in_stock" | "out_of_stock" | "unknown";
}

/* ---------------------------------- utils ---------------------------------- */

export function parsePriceString(raw: string | number | null | undefined): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === "number") return Number.isFinite(raw) && raw > 0 ? raw : null;
  // Strip currency symbols/codes, keep digits, dots, commas
  const cleaned = raw.replace(/[^\d.,]/g, "");
  if (!cleaned) return null;
  let normalised = cleaned;
  // "1.299,99" (EU style) -> "1299.99"
  if (/\d\.\d{3}(,|$)/.test(cleaned) && cleaned.includes(",")) {
    normalised = cleaned.replace(/\./g, "").replace(",", ".");
  } else {
    // "1,299.99" (UK style) -> "1299.99"; lone comma decimal "12,99" -> "12.99"
    if (cleaned.includes(",") && !cleaned.includes(".")) {
      const parts = cleaned.split(",");
      normalised =
        parts[parts.length - 1].length === 2 ? cleaned.replace(",", ".") : cleaned.replace(/,/g, "");
    } else {
      normalised = cleaned.replace(/,/g, "");
    }
  }
  const value = parseFloat(normalised);
  if (!Number.isFinite(value) || value <= 0 || value > 1_000_000) return null;
  return Math.round(value * 100) / 100;
}

export function currencyFromSymbol(text: string): string | null {
  if (text.includes("£")) return "GBP";
  if (text.includes("€")) return "EUR";
  if (text.includes("$")) return "USD";
  return null;
}

function mapAvailability(value: string | null | undefined): ParsedProduct["availability"] {
  if (!value) return "unknown";
  const v = value.toLowerCase();
  if (v.includes("instock") || v.includes("in_stock") || v.includes("limitedavailability") || v.includes("onlineonly") || v.includes("instoreonly"))
    return "in_stock";
  if (v.includes("outofstock") || v.includes("out_of_stock") || v.includes("soldout") || v.includes("discontinued"))
    return "out_of_stock";
  return "unknown";
}

function absoluteUrl(src: string | null | undefined, pageUrl: string): string | null {
  if (!src) return null;
  try {
    return new URL(src, pageUrl).toString();
  } catch {
    return null;
  }
}

/* -------------------------------- JSON-LD ---------------------------------- */

type JsonLdNode = Record<string, unknown>;

function collectJsonLdNodes(value: unknown, out: JsonLdNode[]): void {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const v of value) collectJsonLdNodes(v, out);
    return;
  }
  const node = value as JsonLdNode;
  out.push(node);
  if (node["@graph"]) collectJsonLdNodes(node["@graph"], out);
  if (node["mainEntity"]) collectJsonLdNodes(node["mainEntity"], out);
}

function isProductNode(node: JsonLdNode): boolean {
  const t = node["@type"];
  if (typeof t === "string") return t.toLowerCase().includes("product");
  if (Array.isArray(t)) return t.some((x) => typeof x === "string" && x.toLowerCase().includes("product"));
  return false;
}

function firstString(v: unknown): string | null {
  if (typeof v === "string") return v;
  if (Array.isArray(v)) {
    for (const x of v) {
      const s = firstString(x);
      if (s) return s;
    }
  }
  if (v && typeof v === "object") {
    const obj = v as JsonLdNode;
    if (typeof obj.url === "string") return obj.url;
    if (typeof obj.contentUrl === "string") return obj.contentUrl;
    if (typeof obj.name === "string") return obj.name;
  }
  return null;
}

function extractOffer(node: JsonLdNode): { price: number | null; currency: string | null; availability: string | null } {
  const offersRaw = node.offers ?? node.Offers;
  const offers: JsonLdNode[] = [];
  collectJsonLdNodes(offersRaw, offers);
  for (const offer of offers) {
    const price =
      parsePriceString(offer.price as string | number | undefined) ??
      parsePriceString(offer.lowPrice as string | number | undefined) ??
      parsePriceString(
        (offer.priceSpecification as JsonLdNode | undefined)?.price as string | number | undefined
      );
    if (price !== null) {
      return {
        price,
        currency:
          (typeof offer.priceCurrency === "string" ? offer.priceCurrency : null) ??
          (((offer.priceSpecification as JsonLdNode | undefined)?.priceCurrency as string) || null),
        availability: typeof offer.availability === "string" ? offer.availability : null,
      };
    }
  }
  return { price: null, currency: null, availability: null };
}

function parseJsonLd($: CheerioAPI, pageUrl: string): ParsedProduct | null {
  const scripts = $('script[type="application/ld+json"]');
  for (const el of scripts.toArray()) {
    const raw = $(el).contents().text();
    if (!raw) continue;
    let data: unknown;
    try {
      data = JSON.parse(raw.trim());
    } catch {
      // Some sites embed invalid JSON (trailing commas, control chars) — try a light cleanup
      try {
        data = JSON.parse(raw.trim().replace(/[\u0000-\u001f]+/g, " "));
      } catch {
        continue;
      }
    }
    const nodes: JsonLdNode[] = [];
    collectJsonLdNodes(data, nodes);
    for (const node of nodes) {
      if (!isProductNode(node)) continue;
      const { price, currency, availability } = extractOffer(node);
      if (price === null) continue;
      return {
        title: firstString(node.name),
        price,
        currency,
        imageUrl: absoluteUrl(firstString(node.image), pageUrl),
        availability: mapAvailability(availability),
      };
    }
  }
  return null;
}

/* ------------------------------- site-specific ----------------------------- */

function parseAmazon($: CheerioAPI, pageUrl: string): ParsedProduct | null {
  const title = $("#productTitle").text().trim() || null;

  let priceText: string | null = null;
  const candidates = [
    "#corePriceDisplay_desktop_feature_div span.a-price:not(.a-text-price) span.a-offscreen",
    "#corePrice_feature_div span.a-price span.a-offscreen",
    "span.priceToPay span.a-offscreen",
    "#priceblock_ourprice",
    "#priceblock_dealprice",
    "#sns-base-price",
    "span.a-price:not(.a-text-price) span.a-offscreen",
  ];
  for (const sel of candidates) {
    const t = $(sel).first().text().trim();
    if (t) {
      priceText = t;
      break;
    }
  }
  const price = parsePriceString(priceText);
  if (!title && price === null) return null;

  let imageUrl = $("#landingImage").attr("src") ?? $("#imgBlkFront").attr("src") ?? null;
  if (!imageUrl) {
    const dynamic = $("#landingImage").attr("data-a-dynamic-image");
    if (dynamic) {
      try {
        imageUrl = Object.keys(JSON.parse(dynamic))[0] ?? null;
      } catch {
        /* ignore */
      }
    }
  }

  const availText = $("#availability").text().toLowerCase();
  let availability: ParsedProduct["availability"] = "unknown";
  if (availText.includes("in stock")) availability = "in_stock";
  else if (availText.includes("unavailable") || availText.includes("out of stock"))
    availability = "out_of_stock";
  else if (price !== null) availability = "in_stock";

  return {
    title,
    price,
    currency: priceText ? currencyFromSymbol(priceText) : null,
    imageUrl: absoluteUrl(imageUrl, pageUrl),
    availability,
  };
}

/* --------------------------------- meta tags ------------------------------- */

/** Read a meta tag by property= or name= (sites are inconsistent). */
function meta($: CheerioAPI, key: string): string | undefined {
  return (
    $(`meta[property="${key}"]`).attr("content") ?? $(`meta[name="${key}"]`).attr("content")
  );
}

/** Best-effort page title: og:title -> twitter:title -> first h1 -> first <title>. */
function bestTitle($: CheerioAPI): string | null {
  const og = meta($, "og:title")?.trim();
  if (og) return og;
  const tw = meta($, "twitter:title")?.trim();
  if (tw) return tw;
  const h1 = $("h1").first().text().replace(/\s+/g, " ").trim();
  if (h1) return h1;
  const t = $("title").first().text().trim();
  return t || null;
}

function bestImage($: CheerioAPI, pageUrl: string): string | null {
  return absoluteUrl(meta($, "og:image") ?? meta($, "twitter:image"), pageUrl);
}

function parseMetaTags($: CheerioAPI, pageUrl: string): ParsedProduct | null {
  const metaPrice =
    meta($, "product:price:amount") ??
    meta($, "og:price:amount") ??
    $('meta[itemprop="price"]').attr("content") ??
    $('[itemprop="price"]').attr("content") ??
    $('[itemprop="price"]').first().text();
  const price = parsePriceString(metaPrice);
  if (price === null) return null;

  const currency =
    meta($, "product:price:currency") ??
    meta($, "og:price:currency") ??
    $('meta[itemprop="priceCurrency"]').attr("content") ??
    $('[itemprop="priceCurrency"]').attr("content") ??
    null;

  return {
    title: bestTitle($),
    price,
    currency,
    imageUrl: bestImage($, pageUrl),
    availability: mapAvailability(
      $('meta[property="product:availability"]').attr("content") ??
        $('link[itemprop="availability"]').attr("href") ??
        $('[itemprop="availability"]').attr("href")
    ),
  };
}

/* ------------------------------ embedded JSON ------------------------------ */

/** Last resort: hunt for price fields inside inline JS/JSON blobs. */
function parseEmbeddedJson(html: string, $: CheerioAPI, pageUrl: string): ParsedProduct | null {
  const patterns = [
    /"price"\s*:\s*"?(\d{1,6}(?:[.,]\d{1,2})?)"?/i,
    /"current_price"\s*:\s*"?(\d{1,6}(?:[.,]\d{1,2})?)"?/i,
    /"salePrice"\s*:\s*"?(\d{1,6}(?:[.,]\d{1,2})?)"?/i,
    /"priceValue"\s*:\s*"?(\d{1,6}(?:[.,]\d{1,2})?)"?/i,
    /"now"\s*:\s*"?(\d{1,6}(?:[.,]\d{1,2})?)"?/i,
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m) {
      const price = parsePriceString(m[1]);
      if (price !== null) {
        return {
          title: bestTitle($),
          price,
          currency: currencyFromSymbol(html.slice(Math.max(0, m.index! - 80), m.index! + 80)),
          imageUrl: bestImage($, pageUrl),
          availability: "unknown",
        };
      }
    }
  }
  return null;
}

/* ---------------------------------- main ----------------------------------- */

export function parseProductPage(html: string, pageUrl: string): ParsedProduct | null {
  const $ = cheerio.load(html);
  let host = "";
  try {
    host = new URL(pageUrl).hostname.replace(/^www\./, "");
  } catch {
    /* ignore */
  }

  // Site-specific parsers first where generic data is missing/misleading.
  if (host.includes("amazon.")) {
    const amazon = parseAmazon($, pageUrl);
    if (amazon && amazon.price !== null) return finalise(amazon);
  }

  const jsonLd = parseJsonLd($, pageUrl);
  if (jsonLd && jsonLd.price !== null) return finalise(jsonLd);

  const meta = parseMetaTags($, pageUrl);
  if (meta && meta.price !== null) return finalise(meta);

  const embedded = parseEmbeddedJson(html, $, pageUrl);
  if (embedded && embedded.price !== null) return finalise(embedded);

  return null;
}

function finalise(p: ParsedProduct): ParsedProduct {
  return {
    ...p,
    title: p.title ? p.title.replace(/\s+/g, " ").trim().slice(0, 300) : null,
    currency: p.currency ? p.currency.toUpperCase() : "GBP",
  };
}
