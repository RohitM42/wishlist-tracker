"use client";

interface Props {
  values: number[];
  width?: number;
  height?: number;
  className?: string;
}

/** Tiny step-line price sparkline. Green when trending down (good), coral when up. */
export default function Sparkline({ values, width = 120, height = 32, className }: Props) {
  if (values.length < 2) {
    return (
      <svg width={width} height={height} className={className} aria-hidden>
        <line
          x1={2} y1={height / 2} x2={width - 2} y2={height / 2}
          stroke="#33435a" strokeWidth={1.5} strokeDasharray="3 4" strokeLinecap="round"
        />
      </svg>
    );
  }

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pad = 3;
  const stepX = (width - pad * 2) / (values.length - 1);
  const y = (v: number) => pad + (1 - (v - min) / span) * (height - pad * 2);

  // step-after path (prices hold until they change)
  let d = `M ${pad} ${y(values[0]).toFixed(1)}`;
  for (let i = 1; i < values.length; i++) {
    const x = pad + i * stepX;
    d += ` H ${x.toFixed(1)} V ${y(values[i]).toFixed(1)}`;
  }

  const falling = values[values.length - 1] <= values[0];
  const color = falling ? "#22d98b" : "#ff7a6e";

  return (
    <svg width={width} height={height} className={className} aria-hidden>
      <path d={d} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" opacity={0.9} />
      <circle
        cx={width - pad}
        cy={y(values[values.length - 1])}
        r={2.5}
        fill={color}
      />
    </svg>
  );
}
