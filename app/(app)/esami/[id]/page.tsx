import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Layers, Pencil } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ExamStatusPicker } from "@/components/exams/status-control";
import { ChipLink } from "@/components/ui/chip";
import { PageHeader } from "@/components/ui/page-header";
import { ProgressTrack } from "@/components/ui/progress-track";
import { isNeonColor } from "@/lib/colors";
import { daysBetween, formatShortDate, relativeDays, todayInZone } from "@/lib/core/dates";
import { examProgress, studyMinutes } from "@/lib/core/lessons";
import { formatDuration, formatMinutes } from "@/lib/core/time";
import { LessonsPanel } from "../_components/lessons-panel";
import { OutcomePanel } from "../_components/outcome-panel";
import { SessionsPanel } from "../_components/sessions-panel";
import { TasksPanel } from "../_components/tasks-panel";

export const metadata: Metadata = { title: "Esame" };

const TABS = [
  { key: "lezioni", label: "Lezioni" },
  { key: "appelli", label: "Appelli" },
  { key: "attivita", label: "Attività" },
  { key: "esito", label: "Esito" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const fmtX = (n: number) => `${String(n).replace(".", ",")}x`;

export default async function ExamPage({ params, searchParams }: PageProps<"/esami/[id]">) {
  const { id } = await params;
  const { scheda } = await searchParams;
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const today = todayInZone(profile.timezone);

  const { data: exam } = await supabase.from("exams").select("*").eq("id", id).maybeSingle();
  if (!exam) notFound();

  const isIdoneita = exam.kind === "idoneita";
  const tabs = isIdoneita ? TABS.filter((t) => t.key === "esito" || t.key === "appelli") : TABS;
  const fallback: Tab = isIdoneita ? "esito" : exam.status === "sostenuto" ? "esito" : "lezioni";
  const tab: Tab = tabs.find((t) => t.key === scheda)?.key ?? fallback;

  const [lessonsRes, sessionsRes, tasksRes, cardsRes] = await Promise.all([
    supabase.from("lessons").select("id, title, duration_sec, progress_sec, completed_at").eq("exam_id", id).order("position"),
    supabase
      .from("exam_sessions")
      .select("id, date, registration_deadline, is_target, in_calendar, outcome, location, start_time")
      .eq("exam_id", id)
      .order("date"),
    supabase.from("tasks").select("id, title, duration_min, completed_at").eq("exam_id", id).order("position"),
    supabase.from("flashcards").select("id", { count: "exact", head: true }).eq("exam_id", id),
  ]);
  const cardCount = cardsRes.count ?? 0;
  const lessons = lessonsRes.data ?? [];
  const sessions = sessionsRes.data ?? [];
  const tasks = tasksRes.data ?? [];

  const progress = examProgress(lessons);
  const openTaskMin = tasks.filter((t) => !t.completed_at).reduce((a, t) => a + (t.duration_min ?? 0), 0);
  const remainingStudy = studyMinutes(progress.remainingSec, exam.speed, exam.coefficient) + openTaskMin;
  const target = sessions.find((s) => s.is_target && !s.outcome && s.date >= today);
  const nextSession = sessions.find((s) => !s.outcome && s.date >= today);
  const tone = exam.status === "sostenuto" ? "outline" : isNeonColor(exam.color) ? exam.color : "yellow";

  return (
    <>
      <PageHeader
        title={exam.name}
        backHref="/esami"
        subtitle={[exam.code && `Cod. ${exam.code}`, `${exam.cfu} CFU`, exam.year && `${exam.year}° anno`, isIdoneita && "Idoneità", exam.optional && "Facoltativo"]
          .filter(Boolean)
          .join(" · ")}
        action={
          <div className="flex shrink-0 gap-2">
            {!isIdoneita && (
              <ButtonLink href={`/flashcard/${id}`} variant="outline" className="h-11 px-4" aria-label={`Flashcard (${cardCount})`}>
                <Layers className="size-4" />
                <span className="hidden sm:inline">Flashcard</span> {cardCount}
              </ButtonLink>
            )}
            <ButtonLink href={`/esami/${id}/modifica`} variant="outline" className="h-11 w-11 px-0" aria-label="Modifica esame">
              <Pencil className="size-4" />
            </ButtonLink>
          </div>
        }
      />

      <div className="-mt-2 mb-5">
        <ExamStatusPicker exam={{ id: exam.id, name: exam.name, status: exam.status, kind: exam.kind }} />
      </div>

      {!isIdoneita && (
        <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <Card tone={tone} className="col-span-2">
            <p className="text-sm font-bold">Lezioni viste</p>
            <p className="mt-1 text-4xl font-extrabold">{Math.round(progress.ratio * 100)}%</p>
            <ProgressTrack value={progress.ratio} label="Lezioni viste" onNeon={tone !== "outline"} className="mt-3" />
            <p className="mt-2 text-xs font-semibold opacity-70">
              {progress.completedCount}/{lessons.length} lezioni
              {!progress.byCount && progress.totalSec > 0 && ` · ${formatDuration(progress.watchedSec)} su ${formatDuration(progress.totalSec)}`}
            </p>
          </Card>
          <Card tone="outline">
            <p className="text-sm font-bold">Studio rimanente</p>
            <p className="mt-1 text-3xl font-extrabold">
              {progress.missingDurationOpen > 0 && remainingStudy === 0 ? "—" : formatMinutes(remainingStudy)}
            </p>
            <p className="text-xs text-muted">
              {progress.missingDurationOpen > 0
                ? progress.missingDurationOpen === 1
                  ? "1 lezione senza durata: aggiungila con la ✏️"
                  : `${progress.missingDurationOpen} lezioni senza durata: aggiungile con la ✏️`
                : `video a ${fmtX(exam.speed)} × ${fmtX(exam.coefficient)}${openTaskMin > 0 ? " + attività" : ""}`}
            </p>
          </Card>
          <Card tone="outline">
            <p className="text-sm font-bold">Obiettivo</p>
            {target ? (
              <>
                <p className="mt-1 text-3xl font-extrabold">{formatShortDate(target.date)}</p>
                <p className="text-xs text-muted">
                  {relativeDays(daysBetween(today, target.date))}
                  {target.location && ` · ${target.location}`}
                  {target.start_time && ` · ${target.start_time.slice(0, 5)}`}
                </p>
              </>
            ) : nextSession ? (
              <>
                <p className="mt-2 text-sm text-muted">Nessun appello ⭐ scelto. Il prossimo:</p>
                <p className="text-lg font-extrabold">{formatShortDate(nextSession.date)}</p>
                <p className="text-xs text-muted">{[nextSession.location, nextSession.start_time?.slice(0, 5)].filter(Boolean).join(" · ")}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-muted">Nessun appello in programma</p>
            )}
          </Card>
        </div>
      )}

      <nav aria-label="Sezioni dell'esame" className="mb-5 flex flex-wrap gap-2">
        {tabs.map((t) => (
          <ChipLink key={t.key} href={`/esami/${id}?scheda=${t.key}`} active={tab === t.key} scroll={false}>
            {t.label}
            {t.key === "lezioni" && lessons.length > 0 && ` (${lessons.length})`}
            {t.key === "appelli" && sessions.length > 0 && ` (${sessions.length})`}
            {t.key === "attivita" && tasks.length > 0 && ` (${tasks.length})`}
          </ChipLink>
        ))}
      </nav>

      <div className="max-w-3xl">
        {tab === "lezioni" && <LessonsPanel examId={id} lessons={lessons} />}
        {tab === "appelli" && <SessionsPanel examId={id} sessions={sessions} today={today} />}
        {tab === "attivita" && <TasksPanel examId={id} tasks={tasks} />}
        {tab === "esito" && (
          <OutcomePanel
            examId={id}
            kind={exam.kind}
            passed={exam.status === "sostenuto"}
            grade={exam.grade}
            honors={exam.honors}
            passedOn={exam.passed_on}
            defaultDate={sessions.filter((s) => s.date <= today && !s.outcome).at(-1)?.date ?? today}
          />
        )}
      </div>
    </>
  );
}
