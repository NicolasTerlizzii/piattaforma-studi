import { cn } from "@/lib/cn";
import { formatShortDate } from "@/lib/core/dates";
import { weekdayIndex } from "@/lib/core/planner";
import { WEEKDAYS_SHORT } from "@/lib/core/settings";
import { formatDuration } from "@/lib/core/time";

/**
 * Minigrafico a barre (una sola serie, nero su scheda neon): ore di studio per giorno.
 * Barre arrotondate in cima, spazio di 2px, suggerimento al passaggio e tabella per i lettori di schermo.
 */
export function MiniBars({
  days,
  today,
  className,
  height = "h-24",
  label = "Ore di studio per giorno",
  format = formatDuration,
  min = 3600,
}: {
  days: { date: string; sec: number }[];
  today: string;
  className?: string;
  height?: string;
  label?: string;
  /** testo del valore (default: durata da secondi) */
  format?: (value: number) => string;
  /** valore minimo della scala (default 1 ora) */
  min?: number;
}) {
  const max = Math.max(min, ...days.map((d) => d.sec));
  return (
    <div className={className}>
      <div className={cn("flex items-end gap-0.5 border-b border-black/30", height)} role="img" aria-label={label}>
        {days.map((d) => (
          <div key={d.date} className="group relative flex h-full flex-1 items-end justify-center" title={`${formatShortDate(d.date)}: ${format(d.sec)}`}>
            <div
              className={cn("w-full max-w-7 rounded-t-[4px] bg-black", d.date === today && "bg-black/60")}
              style={{ height: d.sec ? `max(4px, ${(d.sec / max) * 100}%)` : 0 }}
            />
            <span className="pointer-events-none absolute -top-6 z-10 hidden whitespace-nowrap rounded-full bg-black px-2 py-0.5 text-[10px] font-bold text-white group-hover:block">
              {format(d.sec)}
            </span>
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-0.5 text-center text-[10px] font-semibold opacity-70" aria-hidden>
        {days.map((d) => (
          <span key={d.date} className="flex-1">
            {WEEKDAYS_SHORT[weekdayIndex(d.date)].slice(0, 1)}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{label}</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.date}>
              <th>{formatShortDate(d.date)}</th>
              <td>{format(d.sec)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
