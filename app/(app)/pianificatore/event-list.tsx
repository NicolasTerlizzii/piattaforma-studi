"use client";

import { useTransition } from "react";
import { Bell, BookOpen, Pin, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { deleteCalendarEvent } from "./actions";

export type CalendarEventRow = {
  id: string;
  kind: "studio" | "promemoria" | "impegno";
  title: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  note: string | null;
  alarm_minutes: number | null;
  exam: string | null;
};

const ICON = { studio: BookOpen, promemoria: Bell, impegno: Pin } as const;
const LABEL = { studio: "Studio extra", promemoria: "Promemoria", impegno: "Impegno" } as const;

/** Eventi del giorno (sessioni extra, promemoria, impegni) creati nell'app o dall'assistente */
export function EventList({ events }: { events: CalendarEventRow[] }) {
  if (!events.length) return null;
  return (
    <ul className="mb-2 space-y-2">
      {events.map((ev) => (
        <EventRow key={ev.id} ev={ev} />
      ))}
    </ul>
  );
}

function EventRow({ ev }: { ev: CalendarEventRow }) {
  const [pending, start] = useTransition();
  const Icon = ICON[ev.kind];
  const when = ev.start_time ? `${ev.start_time.slice(0, 5)}${ev.end_time ? `–${ev.end_time.slice(0, 5)}` : ""}` : "tutto il giorno";
  return (
    <li className={cn("flex items-center gap-3 rounded-3xl border border-dashed border-line p-3 pl-4", pending && "opacity-50")}>
      <Icon className={cn("size-4 shrink-0", ev.kind === "promemoria" ? "text-neon-yellow" : ev.kind === "studio" ? "text-neon-green" : "text-neon-blue")} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{ev.title}</p>
        <p className="truncate text-xs text-muted">
          <b className="text-white">{when}</b> · {LABEL[ev.kind]}
          {ev.exam ? ` · ${ev.exam}` : ""}
          {ev.alarm_minutes !== null ? " · con avviso" : ""}
        </p>
      </div>
      <button
        type="button"
        aria-label={`Elimina "${ev.title}"`}
        disabled={pending}
        onClick={() => window.confirm(`Eliminare "${ev.title}"?`) && start(() => deleteCalendarEvent(ev.id))}
        className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-surface-2"
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}
