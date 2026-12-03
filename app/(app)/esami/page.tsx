import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { Columns3, LayoutGrid, List, Plus } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ChipLink } from "@/components/ui/chip";
import { PageHeader } from "@/components/ui/page-header";
import { ProgressTrack } from "@/components/ui/progress-track";
import { Star } from "@/components/ui/star";
import { careerSummary, formatDecimal } from "@/lib/core/career";
import { todayInZone } from "@/lib/core/dates";
import { examColumnsOrDefault } from "@/lib/core/exam-columns";
import { examProgress } from "@/lib/core/lessons";
import { cn } from "@/lib/cn";
import { ExamCard, type ExamCardData } from "./_components/exam-card";
import { ExamKanban } from "./_components/exam-kanban";
import { ExamList } from "./_components/exam-list";
import { VIEWS, type ExamView, type ViewExam } from "./_components/exam-views";
import { RememberView } from "./_components/remember-view";

export const metadata: Metadata = { title: "Esami" };

const FILTERS = [
  { key: "tutti", label: "Tutti" },
  { key: "da-sostenere", label: "Da sostenere" },
  { key: "superati", label: "Superati" },
] as const;

export default async function ExamsPage({ searchParams }: PageProps<"/esami">) {
  const { filtro, vista } = await searchParams;
  const filter = FILTERS.find((f) => f.key === filtro)?.key ?? "tutti";
  const savedView = (await cookies()).get("esami_vista")?.value;
  const view: ExamView = VIEWS.find((v) => v.key === vista)?.key ?? VIEWS.find((v) => v.key === savedView)?.key ?? "schede";
  const href = (f: string, v: ExamView) => {
    const q = new URLSearchParams();
    if (f !== "tutti") q.set("filtro", f);
    if (v !== "schede") q.set("vista", v);
    const qs = q.toString();
    return qs ? `/esami?${qs}` : "/esami";
  };
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const today = todayInZone(profile.timezone);

  const [examsRes, lessonsRes, sessionsRes] = await Promise.all([
    supabase.from("exams").select("*").order("position").order("created_at"),
    supabase.from("lessons").select("exam_id, duration_sec, progress_sec, completed_at"),
    supabase.from("exam_sessions").select("exam_id, date, is_target").gte("date", today).is("outcome", null).order("date"),
  ]);
  const exams = examsRes.data ?? [];
  const summary = careerSummary(exams, profile.total_cfu);

  const lessonsByExam = Map.groupBy(lessonsRes.data ?? [], (l) => l.exam_id);
  const nextByExam = new Map<string, string>();
  // Mostra l'appello ⭐ obiettivo se c'è, altrimenti il prossimo
  for (const s of sessionsRes.data ?? []) if (s.is_target) nextByExam.set(s.exam_id, s.date);
  for (const s of sessionsRes.data ?? []) if (!nextByExam.has(s.exam_id)) nextByExam.set(s.exam_id, s.date);

  const cards: (ExamCardData & ViewExam)[] = exams
    .filter((e) => (filter === "superati" ? e.status === "sostenuto" : filter === "da-sostenere" ? e.status !== "sostenuto" : true))
    .map((e) => {
      const lessons = lessonsByExam.get(e.id) ?? [];
      return {
        ...e,
        progress: examProgress(lessons).ratio,
        lessonCount: lessons.length,
        videoSec: lessons.reduce((a, l) => a + (l.duration_sec ?? 0), 0),
        nextSession: nextByExam.get(e.id) ?? null,
      };
    });
  // Schede divise per anno (in ordine di anno); dentro ogni anno vale l'ordine personale
  const byYear = [...Map.groupBy(cards, (c) => c.year).entries()].sort(([a], [b]) => (a ?? 99) - (b ?? 99));

  return (
    <>
      <PageHeader
        title="Esami"
        subtitle={`${summary.examCount} attività · ${summary.plannedCfu} CFU nel piano`}
        action={
          <ButtonLink href="/esami/nuovo" className="h-11 px-4" aria-label="Nuovo esame">
            <Plus className="size-4" />
            <span className="hidden sm:inline">Nuovo esame</span>
          </ButtonLink>
        }
      />

      {/* Riepilogo carriera */}
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card tone="yellow" className="relative col-span-2 overflow-hidden">
          <Star className="absolute right-4 top-4 size-10 text-black" points={8} inner={0.1} />
          <p className="text-sm font-bold">CFU acquisiti</p>
          <p className="mt-1 text-4xl font-extrabold">
            {summary.earnedCfu}
            <span className="text-lg opacity-60">/{summary.totalCfu}</span>
          </p>
          <ProgressTrack value={summary.earnedCfu / summary.totalCfu} label="CFU acquisiti" className="mt-4" />
          <p className="mt-2 text-xs font-semibold opacity-70">
            Ne mancano {summary.missingCfu}
            {summary.plannedCfu < summary.totalCfu && ` · ${summary.totalCfu - summary.plannedCfu} CFU ancora da scegliere nel piano`}
          </p>
        </Card>
        <Card tone="pink">
          <p className="text-sm font-bold">Media ponderata</p>
          <p className="mt-1 text-4xl font-extrabold">{formatDecimal(summary.average)}</p>
          <p className="text-xs font-semibold opacity-70">su {summary.passedCount} superati</p>
        </Card>
        <Card tone="blue">
          <p className="text-sm font-bold">Base di laurea</p>
          <p className="mt-1 text-4xl font-extrabold">{formatDecimal(summary.base, 1)}</p>
          <p className="text-xs font-semibold opacity-70">/110</p>
        </Card>
      </div>

      <RememberView view={view} />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Filtra esami" className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <ChipLink key={f.key} href={href(f.key, view)} active={filter === f.key}>
              {f.label}
            </ChipLink>
          ))}
        </nav>
        <nav aria-label="Vista" className="flex rounded-full border border-line p-0.5">
          {VIEWS.map((v) => {
            const Icon = { schede: LayoutGrid, kanban: Columns3, lista: List }[v.key];
            return (
              <Link
                key={v.key}
                href={href(filter, v.key)}
                aria-current={view === v.key ? "page" : undefined}
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors",
                  view === v.key ? "bg-neon-pink text-black" : "text-ink hover:bg-surface-2",
                )}
              >
                <Icon className="size-3.5" /> {v.label}
              </Link>
            );
          })}
        </nav>
      </div>

      {exams.length === 0 ? (
        <Card tone="outline" className="text-center">
          <p className="font-bold">Nessun esame ancora</p>
          <p className="mt-1 text-sm text-muted">Aggiungi il primo esame del tuo piano di studi.</p>
          <ButtonLink href="/esami/nuovo" className="mt-4">
            <Plus className="size-4" /> Nuovo esame
          </ButtonLink>
        </Card>
      ) : cards.length === 0 ? (
        <p className="text-sm text-muted">Nessun esame in questo filtro.</p>
      ) : view === "kanban" ? (
        <ExamKanban exams={cards} allIds={exams.map((e) => e.id)} />
      ) : view === "lista" ? (
        <ExamList exams={cards} allIds={exams.map((e) => e.id)} columns={examColumnsOrDefault(profile.exam_list_columns)} />
      ) : (
        <div className="space-y-8">
          {byYear.map(([year, list]) => (
            <section key={year ?? "x"} aria-labelledby={`anno-${year ?? "x"}`}>
              <h2 id={`anno-${year ?? "x"}`} className="mb-3 flex items-baseline gap-2 text-lg font-extrabold">
                {year ? `${year}° anno` : "Senza anno"}
                <span className="text-sm font-semibold text-muted">{list.reduce((a, e) => a + e.cfu, 0)} CFU</span>
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
                {list.map((e) => (
                  <ExamCard key={e.id} exam={e} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
