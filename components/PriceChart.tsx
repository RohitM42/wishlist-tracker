"use client";

import { useMemo, useRef, useState } from "react";
import { formatPrice } from "@/lib/stats";

export interface ChartPoint {
  t: number; // ms epoch
  price: number;
}
export interface ChartSeries {
  label: string;
  color: string;
  points: ChartPoint[];
}

interface Props {
  series: ChartSeries[];
  currency: string;
  targetPrice?: number | null;
  height?: number;
}

const W = 800;

/** Full price-history chart: multi-retailer step lines, target line, hover crosshair. */
export default function PriceChart({ series, currency, targetPrice, height = 280 }: Props) {
  const H = height;
  const PAD = { l: 56, r: 16, t: 14, b: 28 };
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);

  const { tMin, tMax, pMin, pMax } = useMemo(() => {
    const all = series.flatMap((s) => s.points);
    const prices = all.map((p) => p.price).concat(targetPrice ? [targetPrice] : []);
    const times = all.map((p) => p.t);
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    const pad = Math.max((hi - lo) * 0.12, hi * 0.02, 0.5);
    return {
      tMin: Math.min(...times),
      tMax: Math.max(...times, Date.now()),
      pMin: Math.max(0, lo - pad),
      pMax: hi + pad,
    };
  }, [series, targetPrice]);

  const hasData = series.some((s) => s.points.length > 0);
  if (!hasData) {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-ink-500">
        No price history yet — it will build up as checks run.
      </div>
    );
  }

  const x = (t: number) =>
    PAD.l + ((t - tMin) / Math.max(tMax - tMin, 1)) * (W - PAD.l - PAD.r);
  const y = (p: number) =>
    PAD.t + (1 - (p - pMin) / Math.max(pMax - pMin, 0.01)) * (H - PAD.t - PAD.b);

  function pathFor(points: ChartPoint[]): string {
    if (!points.length) return "";
    let d = `M ${x(points[0].t).toFixed(1)} ${y(points[0].price).toFixed(1)}`;
    for (let i = 1; i < points.length; i++) {
      d += ` H ${x(points[i].t).toFixed(1)} V ${y(points[i].price).toFixed(1)}`;
    }
    // extend to "now"
    d += ` H ${x(tMax).toFixed(1)}`;
    return d;
  }

  // y-axis ticks
  const ticks = useMemo(() => {
    const count = 4;
    return Array.from({ length: count + 1 }, (_, i) => pMin + ((pMax - pMin) * i) / count);
  }, [pMin, pMax]);

  // x-axis: start / mid / end dates
  const dateTicks = [tMin, (tMin + tMax) / 2, tMax];

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return;
    const px = ((e.clientX - rect.left) / rect.width) * W;
    if (px < PAD.l || px > W - PAD.r) return setHover(null);
    const t = tMin + ((px - PAD.l) / (W - PAD.l - PAD.r)) * (tMax - tMin);
    setHover({ x: px, t });
  }

  function priceAt(points: ChartPoint[], t: number): number | null {
    let val: number | null = null;
    for (const p of points) {
      if (p.t <= t) val = p.price;
      else break;
    }
    return val;
  }

  return (
    <div className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        {/* gridlines + y labels */}
        {ticks.map((tk, i) => (
          <g key={i}>
            <line
              x1={PAD.l} x2={W - PAD.r} y1={y(tk)} y2={y(tk)}
              stroke="#243040" strokeWidth={1} strokeDasharray={i === 0 ? undefined : "2 5"}
            />
            <text x={PAD.l - 8} y={y(tk) + 3.5} textAnchor="end" fontSize={11} fill="#7189a0" fontFamily="var(--font-mono)">
              {formatPrice(Math.round(tk * 100) / 100, currency)}
            </text>
          </g>
        ))}
        {/* x labels */}
        {dateTicks.map((t, i) => (
          <text
            key={i}
            x={x(t)} y={H - 8}
            textAnchor={i === 0 ? "start" : i === dateTicks.length - 1 ? "end" : "middle"}
            fontSize={11} fill="#7189a0" fontFamily="var(--font-mono)"
          >
            {new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
          </text>
        ))}
        {/* target price line */}
        {targetPrice ? (
          <g>
            <line
              x1={PAD.l} x2={W - PAD.r} y1={y(targetPrice)} y2={y(targetPrice)}
              stroke="#ffc35c" strokeWidth={1.25} strokeDasharray="6 5"
            />
            <text x={W - PAD.r} y={y(targetPrice) - 5} textAnchor="end" fontSize={11} fill="#ffc35c" fontFamily="var(--font-mono)">
              target {formatPrice(targetPrice, currency)}
            </text>
          </g>
        ) : null}
        {/* series */}
        {series.map((s) => (
          <path
            key={s.label}
            d={pathFor(s.points)}
            fill="none"
            stroke={s.color}
            strokeWidth={2}
            strokeLinejoin="round"
            opacity={0.92}
          />
        ))}
        {/* hover crosshair */}
        {hover ? (
          <line x1={hover.x} x2={hover.x} y1={PAD.t} y2={H - PAD.b} stroke="#4d6076" strokeWidth={1} />
        ) : null}
        {hover
          ? series.map((s) => {
              const p = priceAt(s.points, hover.t);
              return p === null ? null : (
                <circle key={s.label} cx={hover.x} cy={y(p)} r={3.5} fill={s.color} stroke="#0a0d12" strokeWidth={1.5} />
              );
            })
          : null}
      </svg>

      {/* hover tooltip */}
      {hover ? (
        <div
          className="pointer-events-none absolute top-1 rounded-lg border border-ink-600 bg-ink-900/95 px-3 py-2 text-xs shadow-card"
          style={{
            left: `${Math.min(Math.max((hover.x / W) * 100, 8), 78)}%`,
          }}
        >
          <div className="mb-1 font-mono text-ink-400">
            {new Date(hover.t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
          </div>
          {series.map((s) => {
            const p = priceAt(s.points, hover.t);
            return p === null ? null : (
              <div key={s.label} className="flex items-center gap-2">
                <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
                <span className="text-ink-300">{s.label}</span>
                <span className="ml-auto pl-3 font-mono text-ink-100">{formatPrice(p, currency)}</span>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* legend */}
      {series.length > 1 ? (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 px-1">
          {series.map((s) => (
            <span key={s.label} className="flex items-center gap-1.5 text-xs text-ink-300">
              <span className="inline-block h-2 w-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
