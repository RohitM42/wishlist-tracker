import type { PricePoint } from "./db/schema";

export interface PriceStats {
  lowest: number | null;
  highest: number | null;
  average: number | null;
  average90d: number | null;
  /** 0 (worst price ever) .. 100 (best price ever). Null with <2 distinct prices. */
  dealScore: number | null;
  /** falling | rising | flat over the last 30 days */
  trend: "falling" | "rising" | "flat" | null;
  changes: number;
}

export function computeStats(points: PricePoint[], currentPrice: number | null): PriceStats {
  if (points.length === 0) {
    return {
      lowest: currentPrice,
      highest: currentPrice,
      average: currentPrice,
      average90d: currentPrice,
      dealScore: null,
      trend: null,
      changes: 0,
    };
  }

  const prices = points.map((p) => p.price);
  const lowest = Math.min(...prices);
  const highest = Math.max(...prices);
  const average = round2(prices.reduce((a, b) => a + b, 0) / prices.length);

  const cutoff90 = Date.now() - 90 * 24 * 3600 * 1000;
  const recent = points.filter((p) => p.checkedAt.getTime() >= cutoff90);
  const average90d = recent.length
    ? round2(recent.reduce((a, b) => a + b.price, 0) / recent.length)
    : average;

  let dealScore: number | null = null;
  if (currentPrice !== null && highest > lowest) {
    dealScore = Math.round(((highest - currentPrice) / (highest - lowest)) * 100);
    dealScore = Math.max(0, Math.min(100, dealScore));
  }

  // Trend: average of last 7 days vs the 30 days before that.
  let trend: PriceStats["trend"] = null;
  const now = Date.now();
  const last7 = points.filter((p) => now - p.checkedAt.getTime() <= 7 * 24 * 3600 * 1000);
  const prior = points.filter((p) => {
    const age = now - p.checkedAt.getTime();
    return age > 7 * 24 * 3600 * 1000 && age <= 37 * 24 * 3600 * 1000;
  });
  if (last7.length && prior.length) {
    const a = last7.reduce((x, y) => x + y.price, 0) / last7.length;
    const b = prior.reduce((x, y) => x + y.price, 0) / prior.length;
    const delta = (a - b) / b;
    trend = delta < -0.02 ? "falling" : delta > 0.02 ? "rising" : "flat";
  }

  let changes = 0;
  for (let i = 1; i < prices.length; i++) if (prices[i] !== prices[i - 1]) changes++;

  return { lowest, highest, average, average90d, dealScore, trend, changes };
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const CURRENCY_SYMBOLS: Record<string, string> = { GBP: "£", USD: "$", EUR: "€" };

export function formatPrice(price: number | null | undefined, currency = "GBP"): string {
  if (price === null || price === undefined) return "—";
  const symbol = CURRENCY_SYMBOLS[currency] ?? `${currency} `;
  return `${symbol}${price.toLocaleString("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function percentChange(from: number, to: number): number {
  return Math.round(((to - from) / from) * 1000) / 10;
}
