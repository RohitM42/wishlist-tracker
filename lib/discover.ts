import { identifyRetailer, isBlockedDomain, type Retailer } from "./retailers";

/**
 * Cross-retailer discovery via the Google Programmable Search JSON API
 * (free tier: 100 queries/day — far more than a personal tracker needs).
 *
 * Searches the product name, then filters results down to the trusted UK
 * retailer registry, excluding retailers you already track for that product.
 * Results are candidates for the user to confirm — nothing is added
 * automatically, because auto-matching risks tracking the wrong item.
 */

export interface DiscoveryCandidate {
  url: string;
  title: string;
  snippet: string;
  retailerId: string;
  retailerName: string;
}

export function discoveryConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CSE_KEY && process.env.GOOGLE_CSE_ID);
}

interface CseItem {
  link?: string;
  title?: string;
  snippet?: string;
}

export async function discoverListings(
  query: string,
  excludeRetailerIds: string[]
): Promise<DiscoveryCandidate[]> {
  if (!discoveryConfigured()) {
    throw new Error(
      "Discovery isn't configured. Set GOOGLE_CSE_KEY and GOOGLE_CSE_ID (see SETUP.md)."
    );
  }

  const params = new URLSearchParams({
    key: process.env.GOOGLE_CSE_KEY!,
    cx: process.env.GOOGLE_CSE_ID!,
    q: `${query} buy`,
    num: "10",
    gl: "uk",
  });
  const res = await fetch(`https://www.googleapis.com/customsearch/v1?${params}`, {
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`Google search failed (${res.status}): ${body.slice(0, 200)}`);
  }
  const data = (await res.json()) as { items?: CseItem[] };

  const excluded = new Set(excludeRetailerIds);
  const seenRetailers = new Set<string>();
  const candidates: DiscoveryCandidate[] = [];

  for (const item of data.items ?? []) {
    if (!item.link) continue;
    if (isBlockedDomain(item.link)) continue;
    const retailer: Retailer = identifyRetailer(item.link);
    // Only surface trusted retailers — random shops defeat the point of a curated registry.
    if (!retailer.verified) continue;
    if (excluded.has(retailer.id)) continue;
    if (seenRetailers.has(retailer.id)) continue; // one candidate per retailer
    // Skip obvious non-product pages (search/category/home pages).
    const path = new URL(item.link).pathname;
    if (path === "/" || path.toLowerCase().includes("/search")) continue;

    seenRetailers.add(retailer.id);
    candidates.push({
      url: item.link,
      title: item.title ?? retailer.name,
      snippet: item.snippet ?? "",
      retailerId: retailer.id,
      retailerName: retailer.name,
    });
    if (candidates.length >= 6) break;
  }

  return candidates;
}
