"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { MapPin, Star as StarIcon, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { daysBetween, formatShortDate, relativeDays } from "@/lib/core/dates";
import { addSession, deleteSession, setSessionInCalendar, setTargetSession } from "../actions";
import { CalendarToggle } from "@/components/ui/calendar-toggle";
import { FormMessage } from "./form-message";

export type SessionRowData = {
  id: string;
  date: string;
  registration_deadline: string | null;
  is_target: boolean;
  in_calendar: boolean;
  outcome: "superato" | "non_superato" | "ritirato" | null;
  location: string | null;
  start_time: string | null;
};

const OUTCOME = { superato: "Superato", non_superato: "Non superato", ritirato: "Ritirato" } as const;

export function SessionsPanel({ examId, sessions, today }: { examId: string; sessions: SessionRowData[]; today: string }) {
  const [state, action, pending] = useActionState(addSession.bind(null, examId), undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  const hasTarget = sessions.some((s) => s.is_target);

  return (
    <div className="space-y-4">
      <Card tone="outline">
        <form ref={formRef} action={action} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Data dell'appello">
              <Input name="date" type="date" required min={today} />
            </Field>
            <Field label="Iscrizione entro" hint="Facoltativo: riceverai un promemoria">
              <Input name="registrationDeadline" type="date" />
            </Field>
            <Field label="Aula / sede">
              <Input name="location" placeholder="Es. Aula Mendel" maxLength={120} />
            </Field>
            <Field label="Orario">
              <Input name="startTime" type="time" />
            </Field>
          </div>
          <label className="flex items-center gap-3 text-sm font-semibold">
            <input type="checkbox" name="isTarget" defaultChecked={!hasTarget} className="size-5 accent-neon-yellow" />
            ⭐ Appello obiettivo (il pianificatore punterà a questa data)
          </label>
          <FormMessage state={state} />
          <Button type="submit" disabled={pending} className="h-10">
            Aggiungi appello
          </Button>
        </form>
      </Card>

      {sessions.length > 0 && (
        <ul className="space-y-2">
          {sessions.map((s) => (
            <SessionRow key={s.id} examId={examId} session={s} today={today} />
          ))}
        </ul>
      )}
    </div>
  );
}

function SessionRow({ examId, session: s, today }: { examId: string; session: SessionRowData; today: string }) {
  const [pending, start] = useTransition();
  const days = daysBetween(today, s.date);
  const past = days < 0;
  const regDays = s.registration_deadline ? daysBetween(today, s.registration_deadline) : null;

  return (
    <li
      className={cn(
        "flex items-center gap-3 rounded-[var(--radius-card)] px-4 py-3",
        s.is_target ? "bg-neon-yellow text-black" : "border border-line",
        pending && "opacity-60",
      )}
    >
      <div className="grid size-12 shrink-0 place-items-center rounded-2xl bg-black text-center text-white">
        <span className="text-[10px] font-semibold uppercase leading-none">{formatShortDate(s.date).split(" ")[1]}</span>
        <span className="text-lg font-extrabold leading-none">{formatShortDate(s.date).split(" ")[0]}</span>
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">
          {s.is_target && "⭐ "}
          {s.outcome ? OUTCOME[s.outcome] : past ? "Appello passato" : relativeDays(days)}
        </p>
        {(s.location || s.start_time) && (
          <p className={cn("flex items-center gap-1 text-xs font-semibold", !s.is_target && "text-white/80")}>
            <MapPin className="size-3.5 shrink-0" />
            {[s.location, s.start_time && `ore ${s.start_time.slice(0, 5)}`].filter(Boolean).join(" · ")}
          </p>
        )}
        {s.registration_deadline && !s.outcome && (
          <p className={cn("text-xs", s.is_target ? "opacity-70" : "text-muted")}>
            Iscrizione entro il {formatShortDate(s.registration_deadline)}
            {regDays !== null && regDays >= 0 && regDays <= 7 && <strong> · {relativeDays(regDays)}!</strong>}
          </p>
        )}
      </div>
      {!past && !s.outcome && (
        <CalendarToggle
          compact
          onNeon={s.is_target}
          on={s.in_calendar}
          label={`appello del ${s.date}`}
          onChange={(next) => setSessionInCalendar(examId, s.id, next)}
        />
      )}
      {!s.is_target && !past && !s.outcome && (
        <Button variant="outline" className="h-9 px-3 text-xs" disabled={pending} onClick={() => start(() => setTargetSession(examId, s.id))}>
          <StarIcon className="size-3.5" /> Obiettivo
        </Button>
      )}
      <button
        type="button"
        disabled={pending}
        aria-label={`Elimina appello del ${formatShortDate(s.date)}`}
        onClick={() => {
          if (window.confirm("Eliminare questo appello?")) start(() => deleteSession(examId, s.id));
        }}
        className={cn("grid size-9 place-items-center rounded-full", s.is_target ? "hover:bg-black/10" : "text-muted hover:bg-surface-2 hover:text-neon-pink")}
      >
        <Trash2 className="size-4" />
      </button>
    </li>
  );
}
