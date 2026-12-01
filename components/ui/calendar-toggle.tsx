"use client";

import { useOptimistic, useTransition } from "react";
import { CalendarCheck, CalendarPlus } from "lucide-react";
import { cn } from "@/lib/cn";

/** Pulsante "📅 In calendario": decide cosa finisce nel Calendario Apple collegato */
export function CalendarToggle({
  on,
  onChange,
  label,
  compact,
  onNeon,
}: {
  on: boolean;
  onChange: (next: boolean) => Promise<unknown>;
  label: string;
  compact?: boolean;
  onNeon?: boolean;
}) {
  const [optimistic, setOptimistic] = useOptimistic(on);
  const [pending, start] = useTransition();
  const Icon = optimistic ? CalendarCheck : CalendarPlus;
  return (
    <button
      type="button"
      role="switch"
      aria-checked={optimistic}
      aria-label={optimistic ? `Togli dal calendario: ${label}` : `Metti in calendario: ${label}`}
      title={optimistic ? "In calendario (tocca per togliere)" : "Metti in calendario"}
      disabled={pending}
      onClick={() =>
        start(async () => {
          setOptimistic(!optimistic);
          await onChange(!optimistic);
        })
      }
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full text-xs font-bold transition-colors",
        compact ? "size-9 justify-center" : "h-9 px-3",
        optimistic
          ? onNeon
            ? "bg-black text-white"
            : "bg-neon-blue text-black"
          : onNeon
            ? "border border-black/40 hover:bg-black/10"
            : "border border-line text-muted hover:bg-surface-2 hover:text-white",
      )}
    >
      <Icon className="size-4" />
      {!compact && (optimistic ? "In calendario" : "Calendario")}
    </button>
  );
}
