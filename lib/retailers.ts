/**
 * Trusted UK retailer registry.
 *
 * Unknown domains are still allowed (the generic parser handles most sites
 * that embed schema.org product data) but are labelled "unverified" in the UI.
 * Known marketplaces with unreliable third-party sellers are blocked.
 */

export interface Retailer {
  id: string;
  name: string;
  domains: string[]; // matched against hostname suffixes
  verified: boolean;
}

export const RETAILERS: Retailer[] = [
  { id: "amazon-uk", name: "Amazon UK", domains: ["amazon.co.uk"], verified: true },
  { id: "argos", name: "Argos", domains: ["argos.co.uk"], verified: true },
  { id: "currys", name: "Currys", domains: ["currys.co.uk"], verified: true },
  { id: "john-lewis", name: "John Lewis", domains: ["johnlewis.com"], verified: true },
  { id: "ao", name: "AO.com", domains: ["ao.com"], verified: true },
  { id: "very", name: "Very", domains: ["very.co.uk"], verified: true },
  { id: "boots", name: "Boots", domains: ["boots.com"], verified: true },
  { id: "superdrug", name: "Superdrug", domains: ["superdrug.com"], verified: true },
  { id: "lego", name: "LEGO", domains: ["lego.com"], verified: true },
  { id: "smyths", name: "Smyths Toys", domains: ["smythstoys.com"], verified: true },
  { id: "screwfix", name: "Screwfix", domains: ["screwfix.com"], verified: true },
  { id: "bandq", name: "B&Q", domains: ["diy.com"], verified: true },
  { id: "wickes", name: "Wickes", domains: ["wickes.co.uk"], verified: true },
  { id: "toolstation", name: "Toolstation", domains: ["toolstation.com"], verified: true },
  { id: "jd-sports", name: "JD Sports", domains: ["jdsports.co.uk"], verified: true },
  { id: "sports-direct", name: "Sports Direct", domains: ["sportsdirect.com"], verified: true },
  { id: "nike", name: "Nike", domains: ["nike.com"], verified: true },
  { id: "adidas", name: "Adidas", domains: ["adidas.co.uk", "adidas.com"], verified: true },
  { id: "game", name: "GAME", domains: ["game.co.uk"], verified: true },
  { id: "ebuyer", name: "Ebuyer", domains: ["ebuyer.com"], verified: true },
  { id: "scan", name: "Scan", domains: ["scan.co.uk"], verified: true },
  { id: "overclockers", name: "Overclockers UK", domains: ["overclockers.co.uk"], verified: true },
  { id: "ccl", name: "CCL Computers", domains: ["cclonline.com"], verified: true },
  { id: "box", name: "Box", domains: ["box.co.uk"], verified: true },
  { id: "richer-sounds", name: "Richer Sounds", domains: ["richersounds.com"], verified: true },
  { id: "apple", name: "Apple UK", domains: ["apple.com"], verified: true },
  { id: "ms", name: "M&S", domains: ["marksandspencer.com"], verified: true },
  { id: "next", name: "Next", domains: ["next.co.uk"], verified: true },
  { id: "asos", name: "ASOS", domains: ["asos.com"], verified: true },
  { id: "zalando", name: "Zalando", domains: ["zalando.co.uk"], verified: true },
  { id: "dunelm", name: "Dunelm", domains: ["dunelm.com"], verified: true },
  { id: "ikea", name: "IKEA", domains: ["ikea.com"], verified: true },
  { id: "hmv", name: "HMV", domains: ["hmv.com"], verified: true },
  { id: "whsmith", name: "WHSmith", domains: ["whsmith.co.uk"], verified: true },
  { id: "waterstones", name: "Waterstones", domains: ["waterstones.com"], verified: true },
  { id: "halfords", name: "Halfords", domains: ["halfords.com"], verified: true },
  { id: "decathlon", name: "Decathlon", domains: ["decathlon.co.uk"], verified: true },
  { id: "lush", name: "Lush", domains: ["lush.com"], verified: true },
  { id: "the-works", name: "The Works", domains: ["theworks.co.uk"], verified: true },
  { id: "robert-dyas", name: "Robert Dyas", domains: ["robertdyas.co.uk"], verified: true },
  { id: "ryman", name: "Ryman", domains: ["ryman.co.uk"], verified: true },
  { id: "hobbycraft", name: "Hobbycraft", domains: ["hobbycraft.co.uk"], verified: true },
  { id: "wilko", name: "Wilko", domains: ["wilko.com"], verified: true },
  { id: "matalan", name: "Matalan", domains: ["matalan.co.uk"], verified: true },
  { id: "uniqlo", name: "Uniqlo", domains: ["uniqlo.com"], verified: true },
  { id: "zara", name: "Zara", domains: ["zara.com"], verified: true },
  { id: "hm", name: "H&M", domains: ["hm.com"], verified: true },
];

/** Marketplaces with unvetted third-party sellers — deliberately unsupported. */
const BLOCKED_DOMAINS = [
  "ebay.com",
  "ebay.co.uk",
  "aliexpress.com",
  "alibaba.com",
  "wish.com",
  "temu.com",
  "vinted.co.uk",
  "vinted.com",
  "depop.com",
  "gumtree.com",
  "facebook.com",
  "etsy.com",
  "onbuy.com",
];

function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

function matchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function isBlockedDomain(url: string): boolean {
  const host = hostnameOf(url);
  if (!host) return false;
  return BLOCKED_DOMAINS.some((d) => matchesDomain(host, d));
}

export function identifyRetailer(url: string): Retailer {
  const host = hostnameOf(url);
  if (host) {
    for (const r of RETAILERS) {
      if (r.domains.some((d) => matchesDomain(host, d))) return r;
    }
    // Unverified but allowed — generic parser will attempt it.
    const label = host.split(".").slice(0, -1).join(".") || host;
    return {
      id: `other:${host}`,
      name: label.charAt(0).toUpperCase() + label.slice(1),
      domains: [host],
      verified: false,
    };
  }
  return { id: "unknown", name: "Unknown", domains: [], verified: false };
}
