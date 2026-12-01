import Link from "next/link";
import { ArrowRight, Settings } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { syncPlans } from "@/lib/plans";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { MiniBars } from "@/components/ui/mini-bars";
import { ProgressTrack } from "@/components/ui/progress-track";
import { Star } from "@/components/ui/star";
import { DayList, type DayItem } from "./pianificatore/day-list";
import { cn } from "@/lib/cn";
import { isNeonColor, type NeonColor } from "@/lib/colors";
import { careerSummary, formatDecimal } from "@/lib/core/career";
import { daysBetween, formatShortDate, isoDaysAgo, relativeDays, todayInZone } from "@/lib/core/dates";
import { deadlineLevel, formatEuro, type DeadlineLevel } from "@/lib/core/deadlines";
import { examProgress } from "@/lib/core/lessons";
import { addDays } from "@/lib/core/planner";
import { dailyTotals } from "@/lib/core/stats";
import { formatDuration, formatMinutes } from "@/lib/core/time";

const MAX_TODAY = 5;

const DOT: Record<DeadlineLevel, string> = {
  ok: "bg-neon-green",
  vicina: "bg-neon-yellow",
  urgente: "bg-neon-pink",
  scaduta: "bg-white ring-2 ring-black/40",
  completata: "bg-surface-2",
};

/** Appello mostrato nella scheda principale */
type Focus = {
  examId: string;
  name: string;
  color: NeonColor;
  date: string;
  location: string | null;
  time: string | null;
  missingMin: number | null;
};

export default async function HomePage() {
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const today = todayInZone(profile.timezone);

  // ricalcola il piano al primo accesso della giornata (e fornisce la fattibilità)
  const { plans } = await syncPlans();

  const [examsRes, sessionsRes, itemsRes, deadlinesRes, studyRes] = await Promise.all([
    supabase.from("exams").select("id, name, color, cfu, status, kind, grade, honors"),
    supabase
      .from("exam_sessions")
      .select("date, exam_id, location, start_time")
      .gt("date", today)
      .is("outcome", null)
      .order("is_target", { ascending: false })
      .order("date")
      .limit(1),
    supabase
      .from("plan_items")
      .select("id, date, kind, minutes, start_sec, end_sec, start_time, completed_at, lesson_id, lessons(title, duration_sec), tasks(title), plans(exam_id, exams(name, color))")
      .eq("date", today)
      .order("position"),
    supabase
      .from("deadlines")
      .select("id, title, due_date, amount")
      .is("completed_on", null)
      .lte("due_date", addDays(today, 30))
      .order("due_date"),
    supabase.from("study_sessions").select("started_at, duration_sec").gte("started_at", isoDaysAgo(8)),
  ]);
  const exams = examsRes.data ?? [];
  const examById = new Map(exams.map((e) => [e.id, e]));

  // Appello in primo piano: il piano con l'appello più vicino, altrimenti il prossimo appello
  const planned = plans.filter((p) => p.examDate).sort((a, b) => a.examDate!.localeCompare(b.examDate!));
  const first = planned[0];
  const fallback = sessionsRes.data?.[0];
  const focus: Focus | null = first
    ? {
        examId: first.examId,
        name: first.examName,
        color: isNeonColor(first.color) ? first.color : "yellow",
        date: first.examDate!,
        location: first.sessionLocation,
        time: first.sessionTime,
        missingMin: first.feasibility?.missingMin ?? null,
      }
    : fallback && examById.get(fallback.exam_id)
      ? {
          examId: fallback.exam_id,
          name: examById.get(fallback.exam_id)!.name,
          color: isNeonColor(examById.get(fallback.exam_id)!.color) ? (examById.get(fallback.exam_id)!.color as NeonColor) : "yellow",
          date: fallback.date,
          location: fallback.location,
          time: fallback.start_time?.slice(0, 5) ?? null,
          missingMin: null,
        }
      : null;
  const next = planned[1];

  const { data: focusLessons } = focus
    ? await supabase.from("lessons").select("duration_sec, progress_sec, completed_at").eq("exam_id", focus.examId)
    : { data: null };
  const progress = focusLessons?.length ? examProgress(focusLessons) : null;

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
  // prima le cose da fare, poi quelle fatte
  const shown = [...items.filter((i) => !i.done), ...items.filter((i) => i.done)].slice(0, MAX_TODAY);
  const plannedMin = items.reduce((a, i) => a + i.minutes, 0);
  const doneMin = items.filter((i) => i.done).reduce((a, i) => a + i.minutes, 0);

  const week = dailyTotals(studyRes.data ?? [], today, profile.timezone, 7);
  const weekSec = week.reduce((a, d) => a + d.sec, 0);
  const career = careerSummary(exams, profile.total_cfu);

  const deadlines = (deadlinesRes.data ?? []).map((d) => ({ ...d, level: deadlineLevel(d.due_date, today, null), days: daysBetween(today, d.due_date) }));
  const urgent = deadlines.some((d) => d.level === "urgente" || d.level === "scaduta");

  const rawDate = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long", timeZone: profile.timezone }).format(new Date());
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);

  return (
    <>
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-extrabold leading-tight tracking-tight lg:text-5xl">Ciao, {profile.display_name ?? "studente"}</h1>
          <p className="mt-1 text-sm text-muted">{dateLabel}</p>
        </div>
        <Link href="/impostazioni" aria-label="Impostazioni" className="grid size-11 shrink-0 place-items-center rounded-full border border-line hover:bg-surface-2 lg:hidden">
          <Settings className="size-5" />
        </Link>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {/* Appello */}
        <Link href={focus ? `/esami/${focus.examId}` : "/esami"} className="group order-2 col-span-2">
          <Card tone={focus?.color ?? "yellow"} className="relative h-full overflow-hidden transition-transform group-hover:-translate-y-0.5">
            <Star className="absolute right-4 top-4 size-12 text-black" points={8} inner={0.1} />
            {focus ? (
              <>
                <p className="text-sm font-bold">Prossimo esame</p>
                <p className="mt-1 flex items-baseline gap-2 pr-14">
                  <span className="text-5xl font-extrabold leading-none tracking-tight">{daysBetween(today, focus.date)}</span>
                  <span className="text-lg font-bold">{daysBetween(today, focus.date) === 1 ? "giorno" : "giorni"}</span>
                </p>
                <CardTitle className="mt-2 pr-14">{focus.name}</CardTitle>
                <CardText className="mt-0.5 font-semibold">
                  {formatShortDate(focus.date)}
                  {focus.location ? ` · 📍 ${focus.location}` : ""}
                  {focus.time ? ` · ${focus.time}` : ""}
                </CardText>
                {progress && (
                  <>
                    <ProgressTrack value={progress.ratio} label="Lezioni viste" className="mt-4" />
                    <p className="mt-1.5 text-xs font-semibold">
                      {progress.completedCount}/{focusLessons!.length} lezioni viste
                    </p>
                  </>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-bold">
                  {focus.missingMin !== null && (
                    <span className={cn("rounded-full px-3 py-1", focus.missingMin === 0 ? "bg-black text-white" : "bg-white text-black")}>
                      {focus.missingMin === 0 ? "✅ Sei in tempo" : `⚠ Mancano ${formatMinutes(focus.missingMin)}`}
                    </span>
                  )}
                  {next && (
                    <span className="opacity-70">
                      Poi: {next.examName} {relativeDays(daysBetween(today, next.examDate!))}
                    </span>
                  )}
                </div>
              </>
            ) : (
              <>
                <CardTitle className="pr-16">Nessun appello in programma</CardTitle>
                <CardText className="mt-1">Aggiungi una data d&apos;appello a un esame per vedere qui il conto alla rovescia.</CardText>
              </>
            )}
          </Card>
        </Link>

        {/* Oggi */}
        <Card tone="pink" className="order-3 col-span-2 flex flex-col lg:row-span-2">
          <div className="flex items-baseline justify-between gap-3">
            <CardTitle>Oggi</CardTitle>
            {plannedMin > 0 && (
              <p className="text-sm font-bold">
                {formatMinutes(doneMin)} su {formatMinutes(plannedMin)}
              </p>
            )}
          </div>
          {plannedMin > 0 && (
            <div className="mb-4 mt-2 h-1.5 rounded-full bg-black/15">
              <div className="h-full rounded-full bg-black" style={{ width: `${Math.round((doneMin / plannedMin) * 100)}%` }} />
            </div>
          )}
          {items.length ? (
            <>
              <DayList items={shown} canComplete onNeon />
              {items.length > MAX_TODAY && <p className="mt-2 text-xs font-semibold opacity-70">+{items.length - MAX_TODAY} altre attività</p>}
            </>
          ) : (
            <p className="mt-3 text-sm">
              {plans.length ? "Niente in programma oggi: giornata libera o di riposo." : "Crea un piano: ogni giorno troverai qui le lezioni da seguire."}
            </p>
          )}
          <Link href="/pianificatore" className="mt-auto inline-flex items-center gap-1 pt-5 text-xs font-bold">
            {plans.length ? "Vai al piano" : "Crea il tuo piano"} <ArrowRight className="size-3.5" />
          </Link>
        </Card>

        {/* Settimana */}
        <Link href="/statistiche" className="group order-4">
          <Card tone="blue" className="h-full transition-transform group-hover:-translate-y-0.5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2">
              <CardTitle className="text-lg">Settimana</CardTitle>
              <span className="whitespace-nowrap text-sm font-extrabold">{formatDuration(weekSec)}</span>
            </div>
            <MiniBars days={week} today={today} height="h-16" className="mt-3" label="Ore di studio negli ultimi 7 giorni" />
          </Card>
        </Link>

        {/* Carriera */}
        <Link href="/esami" className="group order-5">
          <Card tone="green" className="h-full transition-transform group-hover:-translate-y-0.5">
            <CardTitle className="text-lg">Carriera</CardTitle>
            <p className="mt-2 text-3xl font-extrabold leading-none">
              {career.earnedCfu}
              <span className="text-base font-bold opacity-60">/{career.totalCfu}</span>
            </p>
            <p className="mt-1 text-xs font-semibold opacity-70">CFU acquisiti</p>
            <p className="mt-3 text-sm font-bold">Media {formatDecimal(career.average)}</p>
            <p className="text-xs opacity-70">Base di laurea {formatDecimal(career.base)}</p>
          </Card>
        </Link>

        {/* Scadenze: in cima su mobile se ce n'è una urgente */}
        <Card tone={urgent ? "pink" : "outline"} className={cn("col-span-2 lg:order-6 lg:col-span-4", urgent ? "order-1" : "order-6")}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <CardTitle className="text-lg">{urgent ? "⚠ Scadenze vicine" : "Scadenze"}</CardTitle>
            <Link href="/amministrazione" className={cn("inline-flex items-center gap-1 text-xs font-bold", urgent ? "" : "text-muted hover:text-white")}>
              Vedi tutte <ArrowRight className="size-3.5" />
            </Link>
          </div>
          {deadlines.length ? (
            <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
              {deadlines.map((d) => (
                <li key={d.id} className="flex items-center gap-2.5 text-sm">
                  <span className={cn("size-2.5 shrink-0 rounded-full", urgent && d.level === "urgente" ? "bg-black" : DOT[d.level])} aria-hidden />
                  <span className="min-w-0 flex-1 truncate font-semibold">{d.title}</span>
                  <span className={cn("shrink-0 text-xs", urgent ? "font-bold" : "text-muted")}>
                    {d.amount !== null ? `${formatEuro(Number(d.amount))} · ` : ""}
                    {d.days < 0 ? "scaduta" : relativeDays(d.days)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Niente in scadenza nei prossimi 30 giorni.</p>
          )}
        </Card>
      </div>
    </>
  );
}
