import type { Metadata } from "next";
import { getProfile, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { isoDaysAgo, todayInZone } from "@/lib/core/dates";
import { formatDuration } from "@/lib/core/time";
import { TimerApp, type TimerExam } from "./timer-app";

export const metadata: Metadata = { title: "Timer" };

export default async function TimerPage({ searchParams }: PageProps<"/timer">) {
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const sp = await searchParams;
  const pick = (v: string | string[] | undefined) => (typeof v === "string" ? v : null);

  const [examsRes, lessonsRes, sessionsRes] = await Promise.all([
    supabase.from("exams").select("id, name, color").eq("kind", "esame").neq("status", "sostenuto").order("year").order("name"),
    supabase
      .from("lessons")
      .select("id, exam_id, title, duration_sec, progress_sec")
      .is("completed_at", null)
      .order("position"),
    supabase
      .from("study_sessions")
      .select("id, started_at, duration_sec, pomodoros, mode, exams(name), lessons(title)")
      .gte("started_at", isoDaysAgo(2))
      .order("started_at", { ascending: false })
      .limit(20),
  ]);

  const exams: TimerExam[] = (examsRes.data ?? []).map((e) => ({
    id: e.id,
    name: e.name,
    color: e.color,
    lessons: (lessonsRes.data ?? [])
      .filter((l) => l.exam_id === e.id)
      .map((l) => ({ id: l.id, title: l.title, durationSec: l.duration_sec, progressSec: l.progress_sec })),
  }));

  const today = todayInZone(profile.timezone);
  const todaySessions = (sessionsRes.data ?? []).filter((s) => todayInZone(profile.timezone, new Date(s.started_at)) === today);
  const todaySec = todaySessions.reduce((a, s) => a + s.duration_sec, 0);
  const timeFmt = new Intl.DateTimeFormat("it-IT", { hour: "2-digit", minute: "2-digit", timeZone: profile.timezone });

  return (
    <>
      <PageHeader title="Timer" subtitle={`Oggi hai studiato ${formatDuration(todaySec)}`} />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <TimerApp
          config={{ work: profile.pomodoro_work, short: profile.pomodoro_short_break, long: profile.pomodoro_long_break, every: profile.pomodoro_long_every }}
          exams={exams}
          initial={{ examId: pick(sp.esame), lessonId: pick(sp.lezione), planItemId: pick(sp.attivita) }}
        />
        <Card tone="outline" className="h-fit">
          <CardTitle className="mb-3">Sessioni di oggi</CardTitle>
          {todaySessions.length ? (
            <ul className="space-y-3">
              {todaySessions.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{s.lessons?.title ?? s.exams?.name ?? "Studio libero"}</p>
                    <p className="text-xs text-muted">
                      {timeFmt.format(new Date(s.started_at))} · {s.mode === "pomodoro" ? `🍅 ${s.pomodoros}` : "cronometro"}
                      {s.lessons?.title && s.exams?.name ? ` · ${s.exams.name}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 font-bold">{formatDuration(s.duration_sec)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">Ancora nessuna sessione oggi.</p>
          )}
        </Card>
      </div>
    </>
  );
}
