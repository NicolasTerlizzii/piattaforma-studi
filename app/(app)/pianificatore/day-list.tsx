"use client";

import Link from "next/link";
import { useTransition } from "react";
import { CalendarClock, Check, Play } from "lucide-react";
import { cn } from "@/lib/cn";
import { NEON_BG, isNeonColor } from "@/lib/colors";
import { formatClock, formatMinutes } from "@/lib/core/time";
import { postponePlanItem, setPlanItemDone } from "./actions";

export type DayItem = {
  id: string;
  date: string;
  kind: "lezione" | "attivita" | "ripasso";
  minutes: number;
  startSec: number | null;
  endSec: number | null;
  durationSec: number | null;
  done: boolean;
  title: string;
  lessonId: string | null;
  examId: string | null;
  examName: string;
  color: string;
  startTime?: string | null;
};

export function DayList({
  items,
  canComplete,
  compact,
  onNeon,
  canPostpone,
}: {
  items: DayItem[];
  canComplete: boolean;
  compact?: boolean;
  /** righe compatte nere, per stare su una scheda colorata (Home) */
  onNeon?: boolean;
  /** mostra "Sposta a domani" (solo per oggi) */
  canPostpone?: boolean;
}) {
  if (!items.length) return <p className={cn("text-sm text-muted", !compact && "rounded-[var(--radius-card)] border border-line p-5")}>Niente in programma.</p>;
  return (
    <ul className={onNeon ? "space-y-1.5" : "space-y-2"}>
      {items.map((it) => (
        <Row key={it.id} item={it} canComplete={canComplete} onNeon={onNeon} canPostpone={canPostpone} />
      ))}
    </ul>
  );
}

function Row({ item, canComplete, onNeon, canPostpone }: { item: DayItem; canComplete: boolean; onNeon?: boolean; canPostpone?: boolean }) {
  const [pending, start] = useTransition();
  const end = item.startTime ? addMinutes(item.startTime, item.minutes) : null;
  const partial = item.kind === "lezione" && item.startSec !== null && item.endSec !== null && item.durationSec !== null && (item.startSec > 0 || item.endSec < item.durationSec);
  const timerHref = `/timer?esame=${item.examId ?? ""}${item.lessonId ? `&lezione=${item.lessonId}` : ""}&attivita=${item.id}`;
  return (
    <li
      className={cn(
        "flex items-center gap-3",
        onNeon ? "rounded-2xl border border-black/15 py-2 pl-3 pr-2" : "rounded-3xl border border-line p-3 pl-4",
        item.done && "opacity-55",
        pending && "opacity-60",
      )}
    >
      {!onNeon && <span className={cn("h-10 w-1.5 shrink-0 rounded-full", isNeonColor(item.color) ? NEON_BG[item.color] : "bg-white")} aria-hidden />}
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-semibold", item.done && "line-through")}>{item.title}</p>
        <p className={cn("truncate text-xs", onNeon ? "opacity-70" : "text-muted")}>
          {item.startTime ? <b className={onNeon ? "" : "text-white"}>{`${item.startTime.slice(0, 5)}${end ? `–${end}` : ""} · `}</b> : null}
          {item.examName} · {formatMinutes(item.minutes)}
          {partial ? ` · video ${formatClock(item.startSec!)}–${formatClock(item.endSec!)}` : ""}
          {item.kind === "attivita" ? " · attività" : ""}
        </p>
      </div>
      {canPostpone && !item.done && item.kind !== "ripasso" && (
        <button
          type="button"
          aria-label={`Sposta "${item.title}" a domani`}
          title="Sposta a domani"
          disabled={pending}
          onClick={() => start(async () => void (await postponePlanItem(item.id)))}
          className={cn("grid size-9 shrink-0 place-items-center rounded-full border", onNeon ? "border-black/40 hover:bg-black/10" : "border-line hover:bg-surface-2")}
        >
          <CalendarClock className="size-4" />
        </button>
      )}
      {!item.done && item.kind !== "ripasso" && (
        <Link href={timerHref} aria-label={`Avvia il timer per ${item.title}`} className={cn("grid size-9 shrink-0 place-items-center rounded-full", onNeon ? "bg-black text-white hover:bg-black/80" : "bg-white text-black hover:bg-white/85")}>
          <Play className="size-4 fill-current" />
        </Link>
      )}
      {canComplete && (
        <button
          type="button"
          role="checkbox"
          aria-checked={item.done}
          aria-label={`Segna "${item.title}" come ${item.done ? "da fare" : "fatta"}`}
          disabled={pending}
          onClick={() => start(() => setPlanItemDone(item.id, !item.done))}
          className={cn(
            "grid size-9 shrink-0 place-items-center rounded-full border",
            onNeon
              ? item.done
                ? "border-black bg-black text-white"
                : "border-black/40 hover:bg-black/10"
              : item.done
                ? "border-neon-green bg-neon-green text-black"
                : "border-line hover:bg-surface-2",
          )}
        >
          <Check className="size-4" />
        </button>
      )}
    </li>
  );
}

function addMinutes(hhmm: string, minutes: number): string | null {
  const [h, m] = hhmm.split(":").map(Number);
  const t = h * 60 + m + minutes;
  if (t > 24 * 60) return null;
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}
