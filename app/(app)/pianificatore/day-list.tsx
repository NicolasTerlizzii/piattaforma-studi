"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Check, Play } from "lucide-react";
import { cn } from "@/lib/cn";
import { NEON_BG, isNeonColor } from "@/lib/colors";
import { formatClock, formatMinutes } from "@/lib/core/time";
import { setPlanItemDone } from "./actions";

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
};

export function DayList({ items, canComplete, compact }: { items: DayItem[]; canComplete: boolean; compact?: boolean }) {
  if (!items.length) return <p className={cn("text-sm text-muted", !compact && "rounded-[var(--radius-card)] border border-line p-5")}>Niente in programma.</p>;
  return (
    <ul className="space-y-2">
      {items.map((it) => (
        <Row key={it.id} item={it} canComplete={canComplete} />
      ))}
    </ul>
  );
}

function Row({ item, canComplete }: { item: DayItem; canComplete: boolean }) {
  const [pending, start] = useTransition();
  const partial = item.kind === "lezione" && item.startSec !== null && item.endSec !== null && item.durationSec !== null && (item.startSec > 0 || item.endSec < item.durationSec);
  const timerHref = `/timer?esame=${item.examId ?? ""}${item.lessonId ? `&lezione=${item.lessonId}` : ""}&attivita=${item.id}`;
  return (
    <li className={cn("flex items-center gap-3 rounded-3xl border border-line p-3 pl-4", item.done && "opacity-55", pending && "opacity-60")}>
      <span className={cn("h-10 w-1.5 shrink-0 rounded-full", isNeonColor(item.color) ? NEON_BG[item.color] : "bg-white")} aria-hidden />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm font-semibold", item.done && "line-through")}>{item.title}</p>
        <p className="truncate text-xs text-muted">
          {item.examName} · {formatMinutes(item.minutes)}
          {partial ? ` · video ${formatClock(item.startSec!)}–${formatClock(item.endSec!)}` : ""}
          {item.kind === "attivita" ? " · attività" : ""}
        </p>
      </div>
      {!item.done && item.kind !== "ripasso" && (
        <Link href={timerHref} aria-label={`Avvia il timer per ${item.title}`} className="grid size-9 shrink-0 place-items-center rounded-full bg-white text-black hover:bg-white/85">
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
          className={cn("grid size-9 shrink-0 place-items-center rounded-full border", item.done ? "border-neon-green bg-neon-green text-black" : "border-line hover:bg-surface-2")}
        >
          <Check className="size-4" />
        </button>
      )}
    </li>
  );
}
