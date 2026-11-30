import type { Metadata } from "next";
import { getProfile, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { ProgressTrack } from "@/components/ui/progress-track";
import { cn } from "@/lib/cn";
import { NEON_BG, isNeonColor } from "@/lib/colors";
import { careerSummary, formatDecimal } from "@/lib/core/career";
import { isoDaysAgo, todayInZone } from "@/lib/core/dates";
import { addDays } from "@/lib/core/planner";
import { dailyTotals, realCoefficient, studyStreak } from "@/lib/core/stats";
import { formatDuration, formatMinutes } from "@/lib/core/time";
import { MiniBars } from "@/components/ui/mini-bars";
import { ApplyCoefficient } from "./apply-button";

export const metadata: Metadata = { title: "Statistiche" };

const fmtX = (n: number) => `${String(n).replace(".", ",")}x`;

export default async function StatsPage() {
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const today = todayInZone(profile.timezone);

  const [sessionsRes, examsRes, lessonsRes, itemsRes, reviewsRes] = await Promise.all([
    supabase.from("study_sessions").select("started_at, duration_sec, exam_id, lesson_id").gte("started_at", isoDaysAgo(120)).order("started_at"),
    supabase.from("exams").select("id, name, color, cfu, status, kind, grade, honors, speed, coefficient"),
    supabase.from("lessons").select("id, exam_id, duration_sec, completed_at"),
    supabase.from("plan_items").select("date, minutes, completed_at").gte("date", addDays(today, -6)).lte("date", today),
    supabase.from("flashcard_reviews").select("reviewed_at, rating").gte("reviewed_at", isoDaysAgo(15)),
  ]);
  const reviews = reviewsRes.data ?? [];
  const cardDays = dailyTotals(reviews.map((r) => ({ started_at: r.reviewed_at, duration_sec: 1 })), today, profile.timezone, 14);
  const cardTotal = cardDays.reduce((a, d) => a + d.sec, 0);
  const cardGood = reviews.filter((r) => r.rating >= 3).length;
  const sessions = sessionsRes.data ?? [];
  const exams = examsRes.data ?? [];
  const lessons = lessonsRes.data ?? [];

  const days = dailyTotals(sessions, today, profile.timezone, 14);
  const streak = studyStreak(sessions, today, profile.timezone);
  const week = days.slice(-7).reduce((a, d) => a + d.sec, 0);
  const prevWeek = days.slice(0, 7).reduce((a, d) => a + d.sec, 0);
  const career = careerSummary(exams, profile.total_cfu);

  const planned = (itemsRes.data ?? []).reduce((a, i) => a + i.minutes, 0);
  const plannedDone = (itemsRes.data ?? []).filter((i) => i.completed_at).reduce((a, i) => a + i.minutes, 0);

  const perExam = exams
    .map((e) => ({ ...e, sec: sessions.filter((s) => s.exam_id === e.id).reduce((a, s) => a + s.duration_sec, 0) }))
    .filter((e) => e.sec > 0)
    .sort((a, b) => b.sec - a.sec);
  const maxExam = Math.max(1, ...perExam.map((e) => e.sec));

  const coefficients = exams
    .filter((e) => e.kind === "esame")
    .map((e) => ({
      exam: e,
      real: realCoefficient(
        lessons.filter((l) => l.exam_id === e.id),
        sessions.filter((s) => s.exam_id === e.id),
        Number(e.speed),
      ),
    }))
    .filter((c) => c.real && Math.abs(c.real.value - Number(c.exam.coefficient)) >= 0.1);

  return (
    <>
      <PageHeader title="Statistiche" backHref="/" subtitle="Quanto studi davvero, e come va il percorso" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card tone="blue" className="col-span-2 lg:col-span-3">
          <div className="flex items-baseline justify-between gap-3">
            <CardTitle>Ultimi 14 giorni</CardTitle>
            <p className="text-sm font-bold">{formatDuration(days.reduce((a, d) => a + d.sec, 0))}</p>
          </div>
          <MiniBars days={days} today={today} height="h-40" className="mt-5" label="Ore di studio per giorno negli ultimi 14 giorni" />
        </Card>

        <Card tone="pink" className="flex flex-col">
          <CardTitle>Serie</CardTitle>
          <p className="mt-2 text-5xl font-extrabold">{streak}</p>
          <CardText>{streak === 1 ? "giorno di fila" : "giorni di fila"}</CardText>
        </Card>

        <Card tone="outline">
          <CardTitle>Settimana</CardTitle>
          <p className="mt-2 text-3xl font-extrabold">{formatDuration(week)}</p>
          <CardText className="text-muted opacity-100">
            {prevWeek ? `${week >= prevWeek ? "+" : "−"}${formatDuration(Math.abs(week - prevWeek))} rispetto alla precedente` : "ultimi 7 giorni"}
          </CardText>
        </Card>

        <Card tone="outline">
          <CardTitle>Piano</CardTitle>
          <p className="mt-2 text-3xl font-extrabold">{planned ? `${Math.round((plannedDone / planned) * 100)}%` : "—"}</p>
          <CardText className="text-muted opacity-100">{planned ? `${formatMinutes(plannedDone)} su ${formatMinutes(planned)} in 7 giorni` : "nessun piano attivo"}</CardText>
        </Card>

        <Card tone="green" className="col-span-2">
          <CardTitle>Carriera</CardTitle>
          <p className="mt-2 text-3xl font-extrabold">
            {career.earnedCfu}
            <span className="text-base font-bold opacity-60">/{career.totalCfu} CFU</span>
          </p>
          <CardText>
            Media {formatDecimal(career.average)} · base di laurea {formatDecimal(career.base)}
          </CardText>
          <ProgressTrack value={career.earnedCfu / career.totalCfu} label="CFU acquisiti" className="mt-4" />
        </Card>

        <Card tone="outline" className="col-span-2">
          <CardTitle className="mb-4">Ore per esame</CardTitle>
          {perExam.length ? (
            <ul className="space-y-3">
              {perExam.map((e) => (
                <li key={e.id}>
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="truncate font-semibold">{e.name}</span>
                    <span className="shrink-0 font-bold">{formatDuration(e.sec)}</span>
                  </div>
                  <div className="h-2 rounded-full bg-surface-2">
                    <div className={cn("h-full rounded-full", isNeonColor(e.color) ? NEON_BG[e.color] : "bg-white")} style={{ width: `${(e.sec / maxExam) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Usa il timer collegato a un esame per vedere qui le ore.</p>
          )}
        </Card>

        <Card tone="yellow" className="col-span-2">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <CardTitle>Flashcard</CardTitle>
            <p className="text-sm font-bold">
              {cardTotal} carte in 14 giorni{reviews.length ? ` · ${Math.round((cardGood / reviews.length) * 100)}% Bene o Facile` : ""}
            </p>
          </div>
          <MiniBars days={cardDays} today={today} height="h-24" className="mt-4" label="Flashcard ripassate per giorno" format={(n) => `${n} carte`} min={10} />
        </Card>

        <Card tone="outline" className="col-span-2">
          <CardTitle className="mb-1">Coefficiente reale</CardTitle>
          <p className="mb-4 text-sm text-muted">Confronta il tempo cronometrato sulle lezioni finite con il coefficiente impostato.</p>
          {coefficients.length ? (
            <ul className="space-y-3">
              {coefficients.map(({ exam, real }) => (
                <li key={exam.id} className="flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{exam.name}</p>
                    <p className="text-xs text-muted">
                      impostato {fmtX(Number(exam.coefficient))} · reale {fmtX(real!.value)} su {real!.lessons} lezioni
                    </p>
                  </div>
                  {real!.value >= 0.5 && real!.value <= 5 && <ApplyCoefficient examId={exam.id} value={real!.value} />}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Servono almeno 2 lezioni con durata, cronometrate col timer e segnate come finite.</p>
          )}
        </Card>
      </div>
    </>
  );
}
