import { cn } from "@/lib/cn";

/** Stella a raggi sottili (splash del riferimento) */
export function Star({
  className,
  points = 8,
  inner = 0.12,
  filled = true,
}: {
  className?: string;
  points?: number;
  /** raggio interno relativo (più basso = punte più sottili) */
  inner?: number;
  filled?: boolean;
}) {
  const coords: string[] = [];
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const r = i % 2 === 0 ? 50 : 50 * inner;
    const a = (Math.PI * i) / points - Math.PI / 2;
    coords.push(`${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`);
  }
  return (
    <svg viewBox="0 0 100 100" className={cn("block", className)} aria-hidden>
      <polygon
        points={coords.join(" ")}
        fill={filled ? "currentColor" : "none"}
        stroke={filled ? "none" : "currentColor"}
        strokeWidth={filled ? 0 : 0.6}
        strokeLinejoin="round"
      />
    </svg>
  );
}
