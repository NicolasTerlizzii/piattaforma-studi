import { cn } from "@/lib/cn";

/**
 * Barra di avanzamento "a pallini" (card Campaign del riferimento):
 * binario scuro, parte completata bianca con pomello, puntini sul resto.
 */
export function ProgressTrack({
  value,
  label,
  className,
  onNeon = true,
}: {
  /** 0–1 */
  value: number;
  label?: string;
  className?: string;
  /** true se la barra sta su una scheda colorata */
  onNeon?: boolean;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
      className={cn(
        "relative flex h-6 items-center rounded-full px-1",
        onNeon ? "bg-black" : "bg-surface-2",
        className,
      )}
    >
      {/* puntini */}
      <div className="absolute inset-x-3 flex justify-between" aria-hidden>
        {Array.from({ length: 10 }).map((_, i) => (
          <span key={i} className="size-1 rounded-full bg-white/50" />
        ))}
      </div>
      {/* parte completata */}
      <div
        className="relative z-10 flex h-4 items-center justify-end rounded-full bg-white transition-[width] duration-500"
        style={{ width: `max(1rem, ${pct}%)` }}
      >
        <span className="mr-0.5 size-3 rounded-full bg-black" />
      </div>
    </div>
  );
}

/** Barra sottile semplice (es. "75%" sotto il saluto in Home) */
export function ThinProgress({ value, className }: { value: number; className?: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div className={cn("h-1.5 w-full rounded-full bg-surface-2", className)}>
      <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  );
}
