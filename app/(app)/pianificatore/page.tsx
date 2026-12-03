import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, ChevronLeft, ChevronRight } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { syncPlans } from "@/lib/plans";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { ChipLink } from "@/components/ui/chip";
import { cn } from "@/lib/cn";
import { NEON_BG, isNeonColor } from "@/lib/colors";
import { formatShortDate, todayInZone } from "@/lib/core/dates";
import { addDays, weekdayIndex } from "@/lib/core/planner";
import { WEEKDAYS_SHORT } from "@/lib/core/settings";
import { formatMinutes } from "@/lib/core/time";
import { AddPlanForm, PlanCard, RecalculateButton } from "./plan-cards";
import { DayList, type DayItem } from "./day-list";
import { EventList, type CalendarEventRow } from "./event-list";
import { CalendarToggle } from "@/components/ui/calendar-toggle";
import { setPlanDayInCalendar } from "./actions";

export const metadata: Metadata = { title: "Pianificatore" };

const VIEWS = { oggi: "Giorno", settimana: "Settimana", mese: "Mese" } as const;
type View = keyof typeof VIEWS;

const ISO = /^\d{4}-\d{2}-\d{2}$/;

export default async function PlannerPage({ searchParams }: PageProps<"/pianificatore">) {
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const sp = await searchParams;
  const today = todayInZone(profile.timezone);
  const view: View = typeof sp.vista === "string" && sp.vista in VIEWS ? (sp.vista as View) : "oggi";
  const day = typeof sp.giorno === "string" && ISO.test(sp.giorno) ? sp.giorno : today;

  const { plans, recalculated } = await syncPlans();

  // intervallo da caricare
  const weekStart = addDays(day, -weekdayIndex(day));
  const monthStart = `${day.slice(0, 8)}01`;
  const gridStart = addDays(monthStart, -weekdayIndex(monthStart));
  const [from, to] = view === "mese" ? [gridStart, addDays(gridStart, 41)] : view === "settimana" ? [weekStart, addDays(weekStart, 6)] : [day, day];
  const rangeFrom = view === "settimana" || view === "oggi" ? (weekStart < from ? weekStart : from) : from;
  const rangeTo = view === "oggi" ? addDays(weekStart, 6) : to;

  const [itemsRes, examsRes, sessionsRes, eventsRes, calDaysRes, availRes, excRes] = await Promise.all([
    supabase
      .from("plan_items")
      .select("id, date, kind, minutes, start_sec, end_sec, start_time, completed_at, position, lesson_id, task_id, lessons(title, duration_sec), tasks(title), plans(exam_id, exams(name, color))")
      .gte("date", rangeFrom)
      .lte("date", rangeTo)
      .order("date")
      .order("position"),
    supabase.from("exams").select("id, name").eq("kind", "esame").neq("status", "sostenuto").order("year").order("name"),
    supabase
      .from("exam_sessions")
      .select("id, exam_id, date, location, start_time")
      .in("exam_id", plans.map((p) => p.examId))
      .is("outcome", null)
      .gt("date", today)
      .order("date"),
    supabase
      .from("calendar_events")
      .select("id, kind, title, date, start_time, end_time, note, alarm_minutes, exams(name)")
      .gte("date", rangeFrom)
      .lte("date", rangeTo)
      .order("date")
      .order("start_time", { nullsFirst: true }),
    supabase.from("calendar_plan_days").select("date").gte("date", rangeFrom).lte("date", rangeTo),
    supabase.from("availability").select("weekday, minutes"),
    supabase.from("availability_exceptions").select("date, minutes").eq("date", day).maybeSingle(),
  ]);
  const dayAvailability = excRes.data?.minutes ?? availRes.data?.find((a) => a.weekday === weekdayIndex(day))?.minutes ?? 0;
  const calDays = new Set((calDaysRes.data ?? []).map((d) => d.date));
  const eventsByDate = new Map<string, CalendarEventRow[]>();
  for (const ev of eventsRes.data ?? []) eventsByDate.set(ev.date, [...(eventsByDate.get(ev.date) ?? []), { ...ev, exam: ev.exams?.name ?? null }]);

  const items: DayItem[] = (itemsRes.data ?? []).map((i) => ({
    id: i.id,
    date: i.date,
    kind: i.kind,
    minutes: i.minutes,
    startSec: i.start_sec,
    endSec: i.end_sec,
    durationSec: i.lessons?.duration_sec ?? null,
    done: Boolean(i.completed_at),
    title: i.kind === "ripasso" ? "Ripasso" : (i.lessons?.title ?? i.tasks?.title ?? "Attività"),
    lessonId: i.lesson_id,
    examId: i.plans?.exam_id ?? null,
    examName: i.plans?.exams?.name ?? "",
    color: i.plans?.exams?.color ?? "yellow",
    startTime: i.start_time,
  }));
  const byDate = new Map<string, DayItem[]>();
  for (const it of items) byDate.set(it.date, [...(byDate.get(it.date) ?? []), it]);

  const examDays = new Map((sessionsRes.data ?? []).map((s) => [s.date, plans.find((p) => p.examId === s.exam_id)?.examName ?? "Appello"]));
  const available = (examsRes.data ?? []).filter((e) => !plans.some((p) => p.examId === e.id));
  const href = (v: View, g: string) => `/pianificatore?vista=${v}&giorno=${g}`;

  const dayItems = byDate.get(day) ?? [];
  const dayTotal = dayItems.reduce((a, i) => a + i.minutes, 0);
  const dayDone = dayItems.filter((i) => i.done).reduce((a, i) => a + i.minutes, 0);

  return (
    <>
      <PageHeader
        title="Pianificatore"
        subtitle={recalculated ? "Piano ricalcolato da oggi con i tuoi progressi" : "Il piano si aggiorna da solo quando studi o cambi qualcosa"}
        action={
          plans.length ? (
            <Link href="/impostazioni#calendario" className="hidden h-10 items-center gap-2 rounded-full border border-line px-4 text-xs font-bold hover:bg-surface-2 sm:inline-flex">
              <CalendarPlus className="size-4" /> Calendario Apple
            </Link>
          ) : null
        }
      />

      {!plans.length ? (
        <Card tone="pink" className="max-w-xl space-y-4">
          <CardTitle>Crea il tuo piano</CardTitle>
          <p className="text-sm">
            Scegli un esame: il piano distribuisce le videolezioni e le attività sui giorni disponibili fino all&apos;appello, lasciando i giorni di ripasso finale.
          </p>
          <AddPlanForm exams={available} onNeon />
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {(Object.keys(VIEWS) as View[]).map((v) => (
                <ChipLink key={v} href={href(v, day)} active={view === v}>
                  {VIEWS[v]}
                </ChipLink>
              ))}
              {day !== today && (
                <Link href={href(view, today)} className="ml-auto text-xs font-bold text-muted hover:text-white">
                  Torna a oggi
                </Link>
              )}
            </div>

            {view !== "mese" && (
              <Card tone="outline" className="p-3">
                <div className="mb-2 flex items-center justify-between px-2">
                  <Link href={href(view, addDays(weekStart, -7))} aria-label="Settimana precedente" className="grid size-8 place-items-center rounded-full hover:bg-surface-2">
                    <ChevronLeft className="size-4" />
                  </Link>
                  <p className="text-sm font-bold">
                    {formatShortDate(weekStart)} – {formatShortDate(addDays(weekStart, 6))}
                  </p>
                  <Link href={href(view, addDays(weekStart, 7))} aria-label="Settimana successiva" className="grid size-8 place-items-center rounded-full hover:bg-surface-2">
                    <ChevronRight className="size-4" />
                  </Link>
                </div>
                <ul className="grid grid-cols-7 gap-1">
                  {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d, i) => {
                    const list = byDate.get(d) ?? [];
                    const mins = list.reduce((a, x) => a + x.minutes, 0);
                    const active = d === day;
                    return (
                      <li key={d}>
                        <Link href={href(view === "settimana" ? "settimana" : "oggi", d)} className="flex flex-col items-center gap-1 rounded-2xl py-2 hover:bg-surface-2">
                          <span className="text-[11px] text-muted">{WEEKDAYS_SHORT[i]}</span>
                          <span
                            className={cn(
                              "grid size-9 place-items-center rounded-full text-sm font-bold",
                              active ? "bg-neon-pink text-black" : d === today ? "border border-white" : "",
                              examDays.has(d) && !active && "bg-neon-yellow text-black",
                            )}
                          >
                            {+d.slice(8)}
                          </span>
                          <span className="text-[10px] font-semibold text-muted">{examDays.has(d) ? "esame" : mins ? formatMinutes(mins) : "·"}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            )}

            {view === "oggi" && (
              <section aria-label={`Attività del ${formatShortDate(day)}`}>
                <div className="mb-3 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold">{day === today ? "Oggi" : formatShortDate(day)}</h2>
                    {dayTotal > 0 && (
                      <p className="text-sm text-muted">
                        {formatMinutes(dayDone)} su {formatMinutes(dayTotal)}
                      </p>
                    )}
                    {dayTotal > dayAvailability && (
                      <p className="mt-1 text-xs font-semibold text-neon-yellow">
                        {formatMinutes(dayTotal)} in programma: più della tua disponibilità ({dayAvailability ? formatMinutes(dayAvailability) : "giorno libero"}), per via del ritmo fisso di qualche esame
                      </p>
                    )}
                  </div>
                  {dayItems.length > 0 && day >= today && (
                    <CalendarToggle on={calDays.has(day)} label={`studio del ${formatShortDate(day)}`} onChange={setPlanDayInCalendar.bind(null, day)} />
                  )}
                </div>
                {examDays.has(day) && <Card tone="yellow" className="mb-3 font-bold">🎓 Appello: {examDays.get(day)}</Card>}
                <EventList events={eventsByDate.get(day) ?? []} />
                <DayList items={dayItems} canComplete={day <= today} canPostpone={day === today} />
              </section>
            )}

            {view === "settimana" && (
              <div className="space-y-5">
                {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map((d) => (
                  <section key={d}>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <h2 className={cn("text-sm font-bold", d === today ? "text-neon-pink" : "text-muted")}>
                        {WEEKDAYS_SHORT[weekdayIndex(d)]} {formatShortDate(d)}
                        {examDays.has(d) ? ` · 🎓 ${examDays.get(d)}` : ""}
                      </h2>
                      {(byDate.get(d) ?? []).length > 0 && d >= today && (
                        <CalendarToggle compact on={calDays.has(d)} label={`studio del ${formatShortDate(d)}`} onChange={setPlanDayInCalendar.bind(null, d)} />
                      )}
                    </div>
                    <EventList events={eventsByDate.get(d) ?? []} />
                    <DayList items={byDate.get(d) ?? []} canComplete={d <= today} compact canPostpone={d === today} />
                  </section>
                ))}
              </div>
            )}

            {view === "mese" && (
              <Card tone="outline" className="p-3">
                <div className="mb-3 flex items-center justify-between px-2">
                  <Link href={href("mese", addDays(monthStart, -1))} aria-label="Mese precedente" className="grid size-8 place-items-center rounded-full hover:bg-surface-2">
                    <ChevronLeft className="size-4" />
                  </Link>
                  <p className="text-sm font-bold capitalize">
                    {new Intl.DateTimeFormat("it-IT", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${monthStart}T12:00:00Z`))}
                  </p>
                  <Link href={href("mese", addDays(monthStart, 32).slice(0, 8) + "01")} aria-label="Mese successivo" className="grid size-8 place-items-center rounded-full hover:bg-surface-2">
                    <ChevronRight className="size-4" />
                  </Link>
                </div>
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAYS_SHORT.map((w) => (
                    <span key={w} className="pb-1 text-[11px] text-muted">
                      {w}
                    </span>
                  ))}
                  {Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)).map((d) => {
                    const list = byDate.get(d) ?? [];
                    const colors = [...new Set(list.map((x) => x.color))];
                    const outside = d.slice(0, 7) !== monthStart.slice(0, 7);
                    return (
                      <Link
                        key={d}
                        href={href("oggi", d)}
                        className={cn(
                          "flex min-h-14 flex-col items-center gap-1 rounded-xl py-1.5 hover:bg-surface-2",
                          outside && "opacity-35",
                          examDays.has(d) && "bg-neon-yellow text-black hover:bg-neon-yellow/80",
                        )}
                      >
                        <span className={cn("grid size-6 place-items-center rounded-full text-xs font-bold", d === today && "bg-neon-pink text-black")}>{+d.slice(8)}</span>
                        <span className="flex gap-0.5">
                          {colors.slice(0, 4).map((c) => (
                            <span key={c} className={cn("size-1.5 rounded-full", isNeonColor(c) ? NEON_BG[c] : "bg-white")} />
                          ))}
                        </span>
                        {list.length > 0 && <span className="hidden text-[10px] text-muted sm:block">{formatMinutes(list.reduce((a, x) => a + x.minutes, 0))}</span>}
                      </Link>
                    );
                  })}
                </div>
              </Card>
            )}
          </div>

          <aside className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold">Esami nel piano</h2>
              <RecalculateButton />
            </div>
            {plans.map((p) => (
              <PlanCard key={p.planId} plan={p} sessions={(sessionsRes.data ?? []).filter((s) => s.exam_id === p.examId)} />
            ))}
            {available.length > 0 && (
              <Card tone="outline">
                <p className="mb-3 text-sm font-bold">Aggiungi un esame</p>
                <AddPlanForm exams={available} />
              </Card>
            )}
            <Link href="/impostazioni#calendario" className="flex h-11 items-center justify-center gap-2 rounded-full bg-white text-xs font-bold text-black hover:bg-white/90">
              <CalendarPlus className="size-4" /> Collega al Calendario Apple
            </Link>
            <a href="/pianificatore/calendario.ics" className="block text-center text-xs font-semibold text-muted hover:text-white">
              oppure scarica una copia (.ics)
            </a>
            <p className="text-xs text-muted">
              Le lezioni senza durata valgono {profile.default_lesson_minutes} minuti di video finché non inserisci quella vera (modificabile in{" "}
              <Link href="/impostazioni" className="underline">
                Impostazioni
              </Link>
              ).
            </p>
          </aside>
        </div>
      )}
    </>
  );
}
