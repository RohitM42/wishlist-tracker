"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import { timeAgo } from "@/lib/format";
import { formatPrice } from "@/lib/stats";

interface AlertRow {
  id: number;
  productId: string | null;
  kind: string;
  message: string;
  price: number | null;
  channel: string;
  createdAt: string;
}

const KIND_META: Record<string, { icon: string; label: string; tone: string }> = {
  lowest_ever: { icon: "🏆", label: "All-time low", tone: "text-mint-300" },
  target_hit: { icon: "🎯", label: "Target hit", tone: "text-mint-300" },
  big_drop: { icon: "📉", label: "Price drop", tone: "text-mint-300" },
  back_in_stock: { icon: "📦", label: "Back in stock", tone: "text-mint-300" },
  out_of_stock: { icon: "😶", label: "Out of stock", tone: "text-coral-400" },
  tracking_broken: { icon: "⚠️", label: "Tracking trouble", tone: "text-amber2-400" },
  digest: { icon: "🗞", label: "Weekly digest", tone: "text-ink-300" },
  test: { icon: "✅", label: "Test", tone: "text-ink-300" },
};

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<AlertRow[] | null>(null);

  useEffect(() => {
    fetch("/api/notifications", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => setAlerts(d.notifications ?? []))
      .catch(() => setAlerts([]));
  }, []);

  return (
    <Shell>
      <h1 className="animate-rise font-display text-3xl font-semibold italic tracking-tight text-ink-100">
        Alert history
      </h1>
      <p className="mt-1 text-sm text-ink-400">
        Everything the tracker has told you (or tried to). Channel “none” means no notifier was
        configured at the time.
      </p>

      <div className="mt-6 space-y-2.5">
        {alerts === null ? (
          Array.from({ length: 5 }).map((_, i) => <div key={i} className="card h-16 animate-pulse bg-ink-900/50" />)
        ) : alerts.length === 0 ? (
          <div className="card px-6 py-14 text-center">
            <p className="font-display text-2xl italic text-ink-600">All quiet so far</p>
            <p className="mt-2 text-sm text-ink-500">
              Alerts appear here when a price hits an all-time low, crosses your target, or drops sharply.
            </p>
          </div>
        ) : (
          alerts.map((a, i) => {
            const meta = KIND_META[a.kind] ?? { icon: "🔔", label: a.kind, tone: "text-ink-300" };
            const body = (
              <div
                className="card flex items-start gap-3.5 px-4 py-3 animate-rise transition-colors hover:border-mint-500/30"
                style={{ animationDelay: `${Math.min(i * 35, 350)}ms` }}
              >
                <span className="mt-0.5 text-lg">{meta.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2">
                    <span className={`text-xs font-semibold uppercase tracking-wide ${meta.tone}`}>{meta.label}</span>
                    {a.price !== null ? <span className="font-mono text-xs text-ink-400">{formatPrice(a.price)}</span> : null}
                    <span className="ml-auto font-mono text-[11px] text-ink-500">
                      {timeAgo(a.createdAt)} · via {a.channel}
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-sm leading-snug text-ink-300">{a.message}</p>
                </div>
              </div>
            );
            return a.productId ? (
              <Link key={a.id} href={`/product/${a.productId}`} className="block">
                {body}
              </Link>
            ) : (
              <div key={a.id}>{body}</div>
            );
          })
        )}
      </div>
    </Shell>
  );
}
