"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import Shell from "@/components/Shell";
import PriceChart, { type ChartSeries } from "@/components/PriceChart";
import type { ProductView } from "@/lib/serialize";
import { formatPrice } from "@/lib/stats";
import { timeAgo, SERIES_COLORS } from "@/lib/format";

interface Point {
  listingId: string;
  price: number;
  availability: string | null;
  checkedAt: string;
}

interface Candidate {
  url: string;
  title: string;
  snippet: string;
  retailerId: string;
  retailerName: string;
}

export default function ProductDetail({ id }: { id: string }) {
  const router = useRouter();
  const [product, setProduct] = useState<ProductView | null>(null);
  const [points, setPoints] = useState<Point[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [range, setRange] = useState<number | null>(null); // days; null = all

  // edit fields
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [knownLow, setKnownLow] = useState("");
  const [dropPct, setDropPct] = useState("");
  const [tags, setTags] = useState("");
  const [note, setNote] = useState("");
  const [newUrl, setNewUrl] = useState("");

  // cross-retailer discovery
  const [candidates, setCandidates] = useState<Candidate[] | null>(null);
  const [discovering, setDiscovering] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/products/${id}`, { cache: "no-store" });
    if (res.status === 404) return setNotFound(true);
    if (res.status === 401) {
      window.location.href = "/login";
      return;
    }
    const data = await res.json();
    setProduct(data.product);
    setPoints(data.points ?? []);
    setName(data.product.name);
    setTarget(data.product.targetPrice?.toString() ?? "");
    setKnownLow(data.product.knownLowPrice?.toString() ?? "");
    setDropPct(data.product.dropAlertPercent?.toString() ?? "10");
    setTags(data.product.tags.join(", "));
    setNote(data.product.note ?? "");
  }, [id]);

  useEffect(() => {
    load();
    const handler = () => load();
    window.addEventListener("wt:refresh", handler);
    return () => window.removeEventListener("wt:refresh", handler);
  }, [load]);

  const series: ChartSeries[] = useMemo(() => {
    if (!product) return [];
    const cutoff = range === null ? 0 : Date.now() - range * 24 * 3600 * 1000;
    return product.listings.map((l, i) => {
      const mine = points
        .filter((p) => p.listingId === l.id)
        .map((p) => ({ t: new Date(p.checkedAt).getTime(), price: p.price }));
      // keep the last point before the cutoff so lines enter from the left edge
      const before = mine.filter((p) => p.t < cutoff);
      const within = mine.filter((p) => p.t >= cutoff);
      const carried = before.length ? [{ t: cutoff, price: before[before.length - 1].price }] : [];
      return {
        label: l.retailerName,
        color: SERIES_COLORS[i % SERIES_COLORS.length],
        points: [...carried, ...within],
      };
    });
  }, [product, points, range]);

  async function patch(body: Record<string, unknown>, message?: string) {
    setBusy("save");
    const res = await fetch(`/api/products/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    setBusy(null);
    if (res.ok) {
      await load();
      if (message) {
        setFlash(message);
        setTimeout(() => setFlash(null), 4000);
      }
    }
  }

  async function saveDetails() {
    await patch(
      {
        name,
        targetPrice: target ? parseFloat(target) : null,
        knownLowPrice: knownLow ? parseFloat(knownLow) : null,
        dropAlertPercent: dropPct ? parseFloat(dropPct) : 10,
        tags: tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
        note: note || null,
      },
      "Saved"
    );
  }

  async function checkListing(listingId: string) {
    setBusy(listingId);
    await fetch(`/api/listings/${listingId}/check`, { method: "POST" });
    setBusy(null);
    await load();
  }

  async function deleteListing(listingId: string) {
    if (!product) return;
    if (product.listings.length === 1) {
      setFlash("A product needs at least one listing — delete the whole item instead.");
      setTimeout(() => setFlash(null), 4000);
      return;
    }
    if (!confirm("Stop tracking this retailer for this item?")) return;
    await fetch(`/api/listings/${listingId}`, { method: "DELETE" });
    await load();
  }

  async function addListingUrl(url: string, busyKey: string): Promise<boolean> {
    setBusy(busyKey);
    const res = await fetch(`/api/products/${id}/listings`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    const data = await res.json();
    setBusy(null);
    if (!res.ok) {
      setFlash(data.error ?? "Couldn't add that URL");
      setTimeout(() => setFlash(null), 5000);
      return false;
    }
    await load();
    return true;
  }

  async function addListing(e: React.FormEvent) {
    e.preventDefault();
    if (!newUrl.trim()) return;
    if (await addListingUrl(newUrl.trim(), "add-listing")) setNewUrl("");
  }

  async function discover() {
    setDiscovering(true);
    setCandidates(null);
    const res = await fetch(`/api/products/${id}/discover`, { cache: "no-store" });
    const data = await res.json();
    setDiscovering(false);
    if (!res.ok) {
      setFlash(data.error ?? "Discovery failed");
      setTimeout(() => setFlash(null), 6000);
    } else {
      setCandidates(data.candidates);
    }
  }

  async function addCandidate(c: Candidate) {
    if (await addListingUrl(c.url, `cand-${c.url}`)) {
      setCandidates((prev) => prev?.filter((x) => x.url !== c.url) ?? null);
      setFlash(`Now tracking at ${c.retailerName}`);
      setTimeout(() => setFlash(null), 4000);
    }
  }

  async function deleteProduct() {
    if (!confirm("Delete this item and all its price history? This can't be undone.")) return;
    await fetch(`/api/products/${id}`, { method: "DELETE" });
    router.push("/");
  }

  if (notFound) {
    return (
      <Shell>
        <div className="card px-6 py-16 text-center">
          <p className="font-display text-2xl italic text-ink-500">That item doesn't exist (any more).</p>
          <Link href="/" className="btn-ghost mt-4">← Back to ledger</Link>
        </div>
      </Shell>
    );
  }

  if (!product) {
    return (
      <Shell>
        <div className="card h-80 animate-pulse bg-ink-900/50" />
      </Shell>
    );
  }

  const best = product.listings.find((l) => l.id === product.bestListingId) ?? product.listings[0];
  const stats = best?.stats;

  return (
    <Shell>
      <div className="animate-rise">
        <Link href="/" className="font-mono text-xs text-ink-500 hover:text-mint-400">← ledger</Link>

        <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-3xl font-semibold italic tracking-tight text-ink-100 sm:text-4xl">
              {product.name}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {product.tags.map((t) => (
                <span key={t} className="chip">#{t}</span>
              ))}
              {product.paused ? <span className="chip border-amber2-400/50 text-amber2-400">paused</span> : null}
              {product.archived ? <span className="chip">archived</span> : null}
              {product.purchased ? (
                <span className="chip border-mint-500/50 text-mint-300">
                  purchased {product.purchasedPrice ? `@ ${formatPrice(product.purchasedPrice, product.currency)}` : ""}
                </span>
              ) : null}
            </div>
          </div>
          <div className="text-right">
            <div className="font-mono text-4xl font-semibold tracking-tight text-ink-100">
              {formatPrice(product.bestPrice, product.currency)}
            </div>
            {product.listings.length > 1 && best ? (
              <div className="mt-1 text-xs text-ink-400">
                best at <span className="text-mint-400">{best.retailerName}</span>
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {flash ? <p className="mt-3 text-sm text-amber2-400">{flash}</p> : null}

      {/* chart */}
      <div className="card mt-6 animate-rise p-4 sm:p-6" style={{ animationDelay: "60ms" }}>
        <div className="mb-3 flex justify-end gap-1">
          {([
            [30, "30d"],
            [90, "90d"],
            [365, "1y"],
            [null, "all"],
          ] as const).map(([days, label]) => (
            <button
              key={label}
              onClick={() => setRange(days)}
              className={`rounded-md px-2.5 py-1 font-mono text-[11px] transition-colors ${
                range === days ? "bg-ink-700 text-mint-300" : "text-ink-500 hover:text-ink-300"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <PriceChart series={series} currency={product.currency} targetPrice={product.targetPrice} />
      </div>

      {/* stats */}
      {stats ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          <StatBox label="lowest ever" value={formatPrice(stats.lowest, product.currency)} sub={best.lowestPriceAt ? timeAgo(best.lowestPriceAt) : undefined} accent />
          <StatBox label="highest" value={formatPrice(stats.highest, product.currency)} />
          <StatBox label="90-day avg" value={formatPrice(stats.average90d, product.currency)} />
          <StatBox label="deal score" value={stats.dealScore !== null ? `${stats.dealScore}/100` : "—"} accent={(stats.dealScore ?? 0) >= 70} />
          <StatBox
            label="30-day trend"
            value={stats.trend === "falling" ? "▾ falling" : stats.trend === "rising" ? "▴ rising" : stats.trend === "flat" ? "→ flat" : "—"}
            accent={stats.trend === "falling"}
          />
          <StatBox label="price changes" value={String(stats.changes)} />
          {product.knownLowPrice !== null ? (
            <StatBox
              label="noted past low"
              value={formatPrice(product.knownLowPrice, product.currency)}
              sub="pre-tracking"
              accent={stats.lowest !== null && stats.lowest <= product.knownLowPrice}
            />
          ) : null}
        </div>
      ) : null}

      {/* listings */}
      <section className="card mt-6 p-4 sm:p-5">
        <h2 className="label">Retailers tracked</h2>
        <div className="divide-y divide-ink-800">
          {product.listings.map((l, i) => (
            <div key={l.id} className="flex flex-wrap items-center gap-3 py-3">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-ink-100 hover:text-mint-300">
                    {l.retailerName} ↗
                  </a>
                  {!l.verified ? <span className="chip text-[10px]">unverified</span> : null}
                  {l.availability === "out_of_stock" ? <span className="chip border-coral-500/40 text-coral-400 text-[10px]">out of stock</span> : null}
                  {l.lastStatus && l.lastStatus !== "ok" ? (
                    <span className="chip border-amber2-400/40 text-amber2-400 text-[10px]" title={l.lastError ?? undefined}>
                      {l.lastStatus} ×{l.consecutiveFailures}
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 font-mono text-xs text-ink-500">checked {timeAgo(l.lastCheckedAt)}</div>
              </div>
              <span className="font-mono text-lg font-semibold text-ink-100">
                {formatPrice(l.currentPrice, l.currency)}
              </span>
              <div className="flex gap-1.5">
                <button className="btn-ghost px-2.5 py-1.5 text-xs" onClick={() => checkListing(l.id)} disabled={busy === l.id}>
                  {busy === l.id ? "…" : "↻ check"}
                </button>
                <button className="btn-danger px-2.5 py-1.5 text-xs" onClick={() => deleteListing(l.id)}>
                  ✕
                </button>
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={addListing} className="mt-3 flex gap-2">
          <input
            className="input flex-1 font-mono text-[13px]"
            placeholder="Add the same item at another retailer (URL) to compare prices…"
            value={newUrl}
            onChange={(e) => setNewUrl(e.target.value)}
          />
          <button className="btn-ghost" disabled={busy === "add-listing" || !newUrl.trim()}>
            {busy === "add-listing" ? "fetching…" : "+ Add"}
          </button>
        </form>

        {/* cross-retailer discovery */}
        <div className="mt-3">
          <button className="btn-ghost text-xs" onClick={discover} disabled={discovering}>
            {discovering ? "searching trusted retailers…" : "🔍 Find at other retailers"}
          </button>
          {candidates !== null ? (
            candidates.length === 0 ? (
              <p className="mt-2 text-xs text-ink-500">
                No matches found at other trusted retailers. Try renaming the item to the exact
                product title and search again.
              </p>
            ) : (
              <ul className="mt-2 divide-y divide-ink-800 rounded-lg border border-ink-800">
                {candidates.map((c) => (
                  <li key={c.url} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="chip text-[10px]">{c.retailerName}</span>
                        <a
                          href={c.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate text-sm text-ink-100 hover:text-mint-300"
                          title={c.title}
                        >
                          {c.title} ↗
                        </a>
                      </div>
                      {c.snippet ? (
                        <p className="mt-0.5 truncate text-xs text-ink-500">{c.snippet}</p>
                      ) : null}
                    </div>
                    <button
                      className="btn-ghost px-2.5 py-1.5 text-xs"
                      onClick={() => addCandidate(c)}
                      disabled={busy === `cand-${c.url}`}
                    >
                      {busy === `cand-${c.url}` ? "fetching…" : "+ Track"}
                    </button>
                  </li>
                ))}
              </ul>
            )
          ) : null}
          {candidates !== null && candidates.length > 0 ? (
            <p className="mt-1.5 text-[11px] text-ink-500">
              Check it's the exact same product (colour, size, bundle) before tracking.
            </p>
          ) : null}
        </div>
      </section>

      {/* edit panel */}
      <section className="card mt-6 p-4 sm:p-5">
        <h2 className="label">Item settings</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="label">Name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label">Target price ({product.currency === "GBP" ? "£" : product.currency})</label>
            <input className="input font-mono" inputMode="decimal" placeholder="notify at or below…" value={target} onChange={(e) => setTarget(e.target.value)} />
          </div>
          <div>
            <label className="label">Known past low ({product.currency === "GBP" ? "£" : product.currency})</label>
            <input
              className="input font-mono"
              inputMode="decimal"
              placeholder="lowest you've seen it before tracking…"
              value={knownLow}
              onChange={(e) => setKnownLow(e.target.value)}
            />
          </div>
          <div>
            <label className="label">Alert on drops of at least (%)</label>
            <input className="input font-mono" inputMode="decimal" value={dropPct} onChange={(e) => setDropPct(e.target.value)} />
          </div>
          <div>
            <label className="label">Tags</label>
            <input className="input" placeholder="comma, separated" value={tags} onChange={(e) => setTags(e.target.value)} />
          </div>
          <div>
            <label className="label">Note</label>
            <input className="input" placeholder="why you want it, size, colour…" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
        </div>
        <div className="mt-4">
          <button className="btn-primary" onClick={saveDetails} disabled={busy === "save"}>
            {busy === "save" ? "saving…" : "Save changes"}
          </button>
        </div>
      </section>

      {/* actions */}
      <section className="mt-6 flex flex-wrap gap-2">
        <button className="btn-ghost" onClick={() => patch({ paused: !product.paused }, product.paused ? "Alerts resumed" : "Alerts paused")}>
          {product.paused ? "▶ Resume alerts" : "⏸ Pause alerts"}
        </button>
        <button
          className="btn-ghost"
          onClick={() =>
            patch(
              product.purchased
                ? { purchased: false }
                : { purchased: true, purchasedPrice: product.bestPrice },
              product.purchased ? "Moved back to wishlist" : "Marked as purchased 🎉"
            )
          }
        >
          {product.purchased ? "↩ Un-purchase" : "✓ Mark purchased"}
        </button>
        <button className="btn-ghost" onClick={() => patch({ archived: !product.archived }, product.archived ? "Unarchived" : "Archived")}>
          {product.archived ? "⤴ Unarchive" : "⤵ Archive"}
        </button>
        <button className="btn-danger ml-auto" onClick={deleteProduct}>
          Delete item
        </button>
      </section>
    </Shell>
  );
}

function StatBox({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: boolean }) {
  return (
    <div className="card px-3.5 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.16em] text-ink-500">{label}</div>
      <div className={`mt-0.5 font-mono text-base font-semibold ${accent ? "text-mint-400" : "text-ink-100"}`}>{value}</div>
      {sub ? <div className="font-mono text-[10px] text-ink-500">{sub}</div> : null}
    </div>
  );
}
