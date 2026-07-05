"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Shell from "@/components/Shell";
import AddForm from "@/components/AddForm";
import ProductCard from "@/components/ProductCard";
import type { ProductView } from "@/lib/serialize";
import { formatPrice } from "@/lib/stats";

type ViewTab = "active" | "purchased" | "archived";
type SortKey = "newest" | "price-asc" | "price-desc" | "deal" | "drop";

export default function DashboardPage() {
  const [products, setProducts] = useState<ProductView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [tab, setTab] = useState<ViewTab>("active");
  const [sort, setSort] = useState<SortKey>("newest");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/products", { cache: "no-store" });
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await res.json();
      setProducts(data.products ?? []);
      setError(null);
    } catch {
      setError("Couldn't load your wishlist.");
    }
  }, []);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener("wt:refresh", handler);
    return () => window.removeEventListener("wt:refresh", handler);
  }, [load]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const p of products ?? []) for (const t of p.tags) set.add(t);
    return [...set].sort();
  }, [products]);

  const visible = useMemo(() => {
    let list = products ?? [];
    list = list.filter((p) =>
      tab === "active" ? !p.archived && !p.purchased : tab === "purchased" ? p.purchased : p.archived
    );
    if (tag) list = list.filter((p) => p.tags.includes(tag));
    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.listings.some((l) => l.retailerName.toLowerCase().includes(q))
      );
    }
    const bestListing = (p: ProductView) =>
      p.listings.find((l) => l.id === p.bestListingId) ?? p.listings[0];
    switch (sort) {
      case "price-asc":
        list = [...list].sort((a, b) => (a.bestPrice ?? Infinity) - (b.bestPrice ?? Infinity));
        break;
      case "price-desc":
        list = [...list].sort((a, b) => (b.bestPrice ?? -1) - (a.bestPrice ?? -1));
        break;
      case "deal":
        list = [...list].sort(
          (a, b) => (bestListing(b)?.stats.dealScore ?? -1) - (bestListing(a)?.stats.dealScore ?? -1)
        );
        break;
      case "drop": {
        const dropPct = (p: ProductView) => {
          const l = bestListing(p);
          if (!l || l.previousPrice === null || l.currentPrice === null || l.previousPrice === 0) return 0;
          return ((l.currentPrice - l.previousPrice) / l.previousPrice) * 100;
        };
        list = [...list].sort((a, b) => dropPct(a) - dropPct(b));
        break;
      }
      default:
        break; // newest = server order
    }
    return list;
  }, [products, tab, tag, query, sort]);

  // headline stats (active items only)
  const stats = useMemo(() => {
    const active = (products ?? []).filter((p) => !p.archived && !p.purchased);
    const priced = active.filter((p) => p.bestPrice !== null);
    const totalNow = priced.reduce((s, p) => s + (p.bestPrice ?? 0), 0);
    const totalHigh = priced.reduce((s, p) => {
      const l = p.listings.find((x) => x.id === p.bestListingId);
      return s + (l?.highestPrice ?? p.bestPrice ?? 0);
    }, 0);
    const atLow = priced.filter((p) => {
      const l = p.listings.find((x) => x.id === p.bestListingId);
      return l && l.currentPrice !== null && l.lowestPrice !== null && l.currentPrice <= l.lowestPrice && l.spark.length > 2;
    }).length;
    return { count: active.length, totalNow, saved: Math.max(0, totalHigh - totalNow), atLow };
  }, [products]);

  return (
    <Shell>
      {/* hero */}
      <div className="mb-6 animate-rise">
        <h1 className="font-display text-4xl font-semibold italic tracking-tight text-ink-100 sm:text-5xl">
          The waiting game,{" "}
          <span className="text-mint-400">won.</span>
        </h1>
        <p className="mt-2 max-w-xl text-sm text-ink-400">
          Paste a product link. Prices get checked every few hours, history builds up, and Telegram
          tells you the moment it's worth buying.
        </p>
      </div>

      <AddForm onAdded={load} />

      {/* stats strip */}
      {products && products.length > 0 ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="tracking" value={String(stats.count)} />
          <Stat label="basket right now" value={formatPrice(stats.totalNow)} />
          <Stat label="below peak by" value={formatPrice(stats.saved)} accent />
          <Stat label="at all-time low" value={String(stats.atLow)} accent={stats.atLow > 0} />
        </div>
      ) : null}

      {/* toolbar */}
      {products && products.length > 0 ? (
        <div className="mt-6 flex flex-wrap items-center gap-2.5">
          <div className="flex rounded-lg border border-ink-700 p-0.5">
            {(["active", "purchased", "archived"] as ViewTab[]).map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors ${
                  tab === t ? "bg-ink-700 text-ink-100" : "text-ink-500 hover:text-ink-300"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
          <input
            className="input max-w-52 py-1.5 text-xs"
            placeholder="Search…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="input w-auto py-1.5 text-xs"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
          >
            <option value="newest">Newest first</option>
            <option value="deal">Best deal score</option>
            <option value="drop">Biggest recent drop</option>
            <option value="price-asc">Price: low → high</option>
            <option value="price-desc">Price: high → low</option>
          </select>
          {allTags.length ? (
            <div className="flex flex-wrap gap-1.5">
              {allTags.map((t) => (
                <button
                  key={t}
                  onClick={() => setTag(tag === t ? null : t)}
                  className={`chip transition-colors ${
                    tag === t ? "border-mint-500/60 text-mint-300" : "hover:border-ink-500"
                  }`}
                >
                  #{t}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* purchased savings recap */}
      {tab === "purchased" && visible.length > 0 ? (
        <PurchasedRecap products={visible} />
      ) : null}

      {/* grid */}
      <div className="mt-5">
        {error ? <p className="text-sm text-coral-400">{error}</p> : null}
        {products === null && !error ? <GridSkeleton /> : null}
        {products !== null && products.length === 0 ? (
          <div className="card mt-4 flex flex-col items-center gap-2 px-6 py-16 text-center">
            <span className="font-display text-3xl italic text-ink-600">Nothing tracked yet</span>
            <p className="max-w-sm text-sm text-ink-500">
              Paste any product URL above — try an Amazon, Argos or John Lewis link — and the ledger
              starts here.
            </p>
          </div>
        ) : null}
        {products !== null && products.length > 0 && visible.length === 0 ? (
          <p className="mt-6 text-sm text-ink-500">Nothing matches that filter.</p>
        ) : null}
        <div className="grid gap-4 md:grid-cols-2">
          {visible.map((p, i) => {
            const best = p.listings.find((l) => l.id === p.bestListingId) ?? p.listings[0];
            return <ProductCard key={p.id} product={p} sparkValues={best?.spark ?? []} index={i} />;
          })}
        </div>
      </div>
    </Shell>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="card px-4 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-500">{label}</div>
      <div className={`mt-0.5 font-mono text-lg font-semibold ${accent ? "text-mint-400" : "text-ink-100"}`}>
        {value}
      </div>
    </div>
  );
}

function PurchasedRecap({ products }: { products: ProductView[] }) {
  const withPrice = products.filter((p) => p.purchasedPrice !== null);
  if (!withPrice.length) return null;
  const paid = withPrice.reduce((s, p) => s + (p.purchasedPrice ?? 0), 0);
  const saved = withPrice.reduce((s, p) => {
    const l = p.listings.find((x) => x.id === p.bestListingId) ?? p.listings[0];
    const high = l?.highestPrice ?? p.purchasedPrice ?? 0;
    return s + Math.max(0, high - (p.purchasedPrice ?? 0));
  }, 0);
  return (
    <div className="card mt-5 flex flex-wrap items-baseline gap-x-6 gap-y-1 px-4 py-3">
      <span className="font-display text-lg italic text-ink-300">Patience paid off:</span>
      <span className="font-mono text-sm text-ink-200">
        {formatPrice(paid)} spent on {withPrice.length} item{withPrice.length === 1 ? "" : "s"}
      </span>
      {saved > 0 ? (
        <span className="font-mono text-sm text-mint-400">{formatPrice(saved)} saved vs peak prices</span>
      ) : null}
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="card h-36 animate-pulse bg-ink-900/50" />
      ))}
    </div>
  );
}
