"use client";

import Link from "next/link";
import type { ProductView } from "@/lib/serialize";
import { formatPrice, percentChange } from "@/lib/stats";
import { timeAgo } from "@/lib/format";
import Sparkline from "./Sparkline";

export default function ProductCard({
  product,
  sparkValues,
  index,
}: {
  product: ProductView;
  sparkValues: number[];
  index: number;
}) {
  const best = product.listings.find((l) => l.id === product.bestListingId) ?? product.listings[0];
  const price = product.bestPrice;
  const prev = best?.previousPrice ?? null;
  const delta = price !== null && prev !== null && prev !== price ? percentChange(prev, price) : null;

  const atLow =
    price !== null && best?.lowestPrice !== null && best !== undefined && price <= best.lowestPrice!;
  const targetHit = product.targetPrice !== null && price !== null && price <= product.targetPrice;
  const outOfStock = best?.availability === "out_of_stock";
  const broken = product.listings.every((l) => l.consecutiveFailures >= 3) && product.listings.length > 0;
  const score = best?.stats.dealScore ?? null;

  return (
    <Link
      href={`/product/${product.id}`}
      className="card group block animate-rise overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-mint-500/40"
      style={{ animationDelay: `${Math.min(index * 45, 400)}ms` }}
    >
      <div className="flex gap-4 p-4">
        {/* image */}
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-ink-700/60 bg-ink-100">
          {best?.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={best.imageUrl}
              alt=""
              className="h-full w-full object-contain p-1"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-ink-850 font-display text-2xl italic text-ink-600">
              {product.name.charAt(0)}
            </div>
          )}
        </div>

        {/* body */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <h3 className="line-clamp-2 text-sm font-medium leading-snug text-ink-100 group-hover:text-mint-300 transition-colors">
              {product.name}
            </h3>
            <Sparkline values={sparkValues} width={90} height={28} className="shrink-0 opacity-90" />
          </div>

          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            {product.listings.map((l) => (
              <span
                key={l.id}
                className={`chip ${l.id === product.bestListingId && product.listings.length > 1 ? "border-mint-500/50 text-mint-300" : ""}`}
              >
                {l.retailerName}
                {!l.verified ? <span title="Unverified retailer">·?</span> : null}
              </span>
            ))}
            {product.tags.map((t) => (
              <span key={t} className="chip border-ink-700 text-ink-500">#{t}</span>
            ))}
          </div>

          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="font-mono text-xl font-semibold tracking-tight text-ink-100">
              {formatPrice(price, product.currency)}
            </span>
            {delta !== null ? (
              <span className={`font-mono text-xs ${delta < 0 ? "text-mint-400" : "text-coral-400"}`}>
                {delta < 0 ? "▾" : "▴"} {Math.abs(delta)}%
              </span>
            ) : null}
            {score !== null ? (
              <span className="ml-auto font-mono text-[11px] text-ink-500" title="Deal score: 100 = best price ever seen">
                deal {score}/100
              </span>
            ) : null}
          </div>
        </div>
      </div>

      {/* footer strip */}
      <div className="flex items-center gap-2 border-t border-ink-800 bg-ink-900/60 px-4 py-2">
        {targetHit ? <Badge tone="mint">🎯 target hit</Badge> : null}
        {atLow && (sparkValues.length > 2) ? <Badge tone="mint">🏆 all-time low</Badge> : null}
        {outOfStock ? <Badge tone="coral">out of stock</Badge> : null}
        {broken ? <Badge tone="amber">⚠ checks failing</Badge> : null}
        {product.paused ? <Badge tone="ink">paused</Badge> : null}
        {product.purchased ? <Badge tone="ink">purchased</Badge> : null}
        <span className="ml-auto font-mono text-[11px] text-ink-500">
          checked {timeAgo(best?.lastCheckedAt)}
        </span>
      </div>
    </Link>
  );
}

function Badge({ tone, children }: { tone: "mint" | "coral" | "amber" | "ink"; children: React.ReactNode }) {
  const styles = {
    mint: "border-mint-500/40 bg-mint-500/10 text-mint-300",
    coral: "border-coral-500/40 bg-coral-500/10 text-coral-400",
    amber: "border-amber2-400/40 bg-amber2-400/10 text-amber2-400",
    ink: "border-ink-600 bg-ink-800 text-ink-400",
  } as const;
  return (
    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${styles[tone]}`}>
      {children}
    </span>
  );
}
