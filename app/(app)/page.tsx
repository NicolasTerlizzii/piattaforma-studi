import Link from "next/link";
import { ArrowRight, Play, Settings } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { ProgressTrack, ThinProgress } from "@/components/ui/progress-track";
import { Star } from "@/components/ui/star";
import { daysBetween, formatShortDate, isoDaysAgo, relativeDays, todayInZone } from "@/lib/core/dates";
import { formatDuration, formatMinutes } from "@/lib/core/time";
import { careerSummary, formatDecimal } from "@/lib/core/career";
import { syncPlans } from "@/lib/plans";

export default async function HomePage() {
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const today = todayInZone(profile.timezone);

  // ricalcola il piano al primo accesso della giornata
  await syncPlans();
  const weekAgo = isoDaysAgo(7);
  const [examsRes, sessionsRes, itemsRes, deadlinesRes, studyRes] = await Promise.all([
    supabase.from("exams").select("id, cfu, status, kind, grade, honors"),
    supabase
      .from("exam_sessions")
      .select("date, exam_id, location, start_time, exams(name)")
      .gte("date", today)
      .is("outcome", null)
      .order("is_target", { ascending: false })
      .order("date")
      .limit(1),
    supabase.from("plan_items").select("id, minutes, completed_at, kind, lessons(title), tasks(title), plans(exams(name))").eq("date", today).order("position"),
    supabase
      .from("deadlines")
      .select("id, title, due_date, amount")
      .is("completed_on", null)
      .order("due_date")
      .limit(3),
    supabase.from("study_sessions").select("duration_sec").gte("started_at", weekAgo),
  ]);

  const exams = examsRes.data ?? [];
  const nextSession = sessionsRes.data?.[0];
  const items = itemsRes.data ?? [];
  const deadlines = deadlinesRes.data ?? [];

  const plannedMin = items.reduce((a, i) => a + i.minutes, 0);
  const doneMin = items.filter((i) => i.completed_at).reduce((a, i) => a + i.minutes, 0);
  const todayPct = plannedMin ? doneMin / plannedMin : 0;
  const career = careerSummary(exams, profile.total_cfu);
  const studiedWeekSec = (studyRes.data ?? []).reduce((a, s) => a + s.duration_sec, 0);
  const urgent = deadlines.filter((d) => daysBetween(today, d.due_date) <= 30);

  return (
    <>
      <header className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-extrabold leading-tight tracking-tight lg:text-5xl">
            Ciao, {profile.display_name ?? "studente"}
          </h1>
          <p className="mt-1 text-sm text-muted">Compiti di oggi</p>
        </div>
        <Link href="/impostazioni" aria-label="Impostazioni" className="grid size-11 place-items-center rounded-full border border-line hover:bg-surface-2 lg:hidden">
          <Settings className="size-5" />
        </Link>
      </header>

      {urgent.some((d) => daysBetween(today, d.due_date) <= 7) && (
        <Link href="/amministrazione" className="mb-5 flex items-center justify-between gap-3 rounded-[var(--radius-card)] bg-neon-pink p-4 text-black">
          <span className="text-sm font-bold">
            ⚠️ {urgent.filter((d) => daysBetween(today, d.due_date) <= 7).map((d) => `${d.title} (${daysBetween(today, d.due_date) < 0 ? "scaduta" : relativeDays(daysBetween(today, d.due_date))})`).join(" · ")}
          </span>
          <ArrowRight className="size-5 shrink-0" />
        </Link>
      )}

      <div className="mb-6 max-w-xl">
        <p className="mb-2 text-lg font-bold">{Math.round(todayPct * 100)}%</p>
        <ThinProgress value={todayPct} />
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        {/* Prossimo appello */}
        <Card tone="yellow" className="relative col-span-2 overflow-hidden">
          <Star className="absolute right-4 top-4 size-12 text-black" points={8} inner={0.1} />
          {nextSession ? (
            <>
              <CardTitle className="pr-16">{nextSession.exams?.name ?? "Prossimo appello"}</CardTitle>
              <CardText className="mt-1">
                Appello il {formatShortDate(nextSession.date)} · {relativeDays(daysBetween(today, nextSession.date))}
              </CardText>
              {(nextSession.location || nextSession.start_time) && (
                <CardText className="font-semibold">
                  📍 {[nextSession.location, nextSession.start_time?.slice(0, 5)].filter(Boolean).join(" · ")}
                </CardText>
              )}
            </>
          ) : (
            <>
              <CardTitle className="pr-16">{exams.length ? "Nessun appello in programma" : "Il tuo primo esame"}</CardTitle>
              <CardText className="mt-1">
                {exams.length ? "Aggiungi una data d'appello per pianificare." : "Aggiungi un esame per iniziare a pianificare."}
              </CardText>
            </>
          )}
          <ProgressTrack value={career.earnedCfu / career.totalCfu} label="CFU acquisiti" className="mt-5" />
        </Card>

        {/* Oggi */}
        <Card tone="pink" className="row-span-2 flex flex-col">
          <CardTitle>
            Lezioni
            <br />
            di oggi
          </CardTitle>
          {items.length ? (
            <>
              <p className="mt-4 text-sm font-semibold">
                {formatMinutes(doneMin)} su {formatMinutes(plannedMin)}
              </p>
              <ul className="mt-3 space-y-1.5 text-xs">
                {items.slice(0, 4).map((i) => (
                  <li key={i.id} className={i.completed_at ? "line-through opacity-50" : ""}>
                    <span className="line-clamp-2 font-semibold">{i.kind === "ripasso" ? `Ripasso ${i.plans?.exams?.name ?? ""}` : (i.lessons?.title ?? i.tasks?.title)}</span>
                  </li>
                ))}
                {items.length > 4 && <li className="opacity-70">+{items.length - 4} altre</li>}
              </ul>
            </>
          ) : (
            <p className="mt-4 text-sm">Nessuna lezione in programma. Crea un piano per riempire la giornata.</p>
          )}
          <Link href="/pianificatore" className="mt-auto inline-flex items-center gap-1 pt-6 text-xs font-bold">
            Vai al piano <ArrowRight className="size-3.5" />
          </Link>
        </Card>

        {/* Timer */}
        <Link href="/timer" className="group lg:row-span-2">
          <Card tone="blue" className="flex h-full flex-col transition-transform group-hover:-translate-y-0.5">
            <CardTitle>Timer</CardTitle>
            <CardText className="mt-1">
              {profile.pomodoro_work}/{profile.pomodoro_short_break} min
            </CardText>
            <span className="mt-4 grid size-10 place-items-center rounded-full bg-black text-white lg:mt-auto lg:size-14">
              <Play className="size-4 fill-current" />
            </span>
          </Card>
        </Link>

        {/* Carriera */}
        <Link href="/esami" className="group">
        <Card tone="green" className="h-full transition-transform group-hover:-translate-y-0.5">
          <CardTitle>Carriera</CardTitle>
          <p className="mt-2 text-3xl font-extrabold">
            {career.earnedCfu}
            <span className="text-base font-bold opacity-60">/{career.totalCfu}</span>
          </p>
          <CardText>CFU · media {formatDecimal(career.average)}</CardText>
        </Card>
        </Link>

        {/* Settimana */}
        <Link href="/statistiche" className="group col-span-2 lg:col-span-1">
        <Card tone="outline" className="flex h-full items-center justify-between transition-colors group-hover:bg-surface-2 lg:block">
          <div>
            <CardTitle>Settimana</CardTitle>
            <CardText className="text-muted opacity-100">Ultimi 7 giorni</CardText>
          </div>
          <p className="text-3xl font-extrabold lg:mt-3">{formatDuration(studiedWeekSec)}</p>
        </Card>
        </Link>

        {/* Scadenze */}
        <Card tone="outline" className="col-span-2 lg:col-span-4">
          <div className="mb-3 flex items-center justify-between">
            <CardTitle>Scadenze</CardTitle>
            <Link href="/amministrazione" className="text-xs font-bold text-muted hover:text-white">
              Vedi tutte
            </Link>
          </div>
          {deadlines.length ? (
            <ul className="space-y-2">
              {deadlines.map((d) => {
                const days = daysBetween(today, d.due_date);
                return (
                  <li key={d.id} className="flex items-center justify-between gap-3 text-sm">
                    <span className="truncate font-semibold">{d.title}</span>
                    <span className={days <= 7 ? "font-bold text-neon-pink" : "text-muted"}>{relativeDays(days)}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-sm text-muted">Nessuna scadenza aperta.</p>
          )}
        </Card>
      </div>

      <Link
        href="/amministrazione"
        className="mt-4 flex h-12 items-center justify-between rounded-full bg-white px-5 text-sm font-bold text-black lg:max-w-md"
      >
        Avvisi ({urgent.length})
        <ArrowRight className="size-5" />
      </Link>
    </>
  );
}
