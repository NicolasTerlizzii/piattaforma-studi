"use client";

import { Minus, Plus } from "lucide-react";
import { cn } from "@/lib/cn";

/** Selettore − valore + (comodo su telefono) */
export function Stepper({
  value,
  onChange,
  min,
  max,
  step,
  format,
  label,
  dark = true,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step: number;
  format?: (v: number) => string;
  label: string;
  dark?: boolean;
}) {
  const btn = cn(
    "grid size-9 place-items-center rounded-full transition-colors disabled:opacity-30",
    dark ? "bg-surface-2 text-white hover:bg-line" : "bg-black text-white hover:bg-black/80",
  );
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <button type="button" className={btn} aria-label={`Diminuisci ${label}`} disabled={value <= min} onClick={() => onChange(Math.max(min, +(value - step).toFixed(2)))}>
        <Minus className="size-4" />
      </button>
      <output className="min-w-16 whitespace-nowrap text-center text-base font-bold tabular-nums" aria-live="polite">
        {format ? format(value) : value}
      </output>
      <button type="button" className={btn} aria-label={`Aumenta ${label}`} disabled={value >= max} onClick={() => onChange(Math.min(max, +(value + step).toFixed(2)))}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}

/** Gruppo di scelte rapide a pillola */
export function ChoiceGroup<T extends number | string>({
  options,
  value,
  onChange,
  format,
  label,
}: {
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  format?: (v: T) => string;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o)}
          type="button"
          role="radio"
          aria-checked={o === value}
          onClick={() => onChange(o)}
          className={cn(
            "h-10 rounded-full px-4 text-sm font-bold transition-colors",
            o === value ? "bg-white text-black" : "border border-line text-white hover:bg-surface-2",
          )}
        >
          {format ? format(o) : String(o)}
        </button>
      ))}
    </div>
  );
}
