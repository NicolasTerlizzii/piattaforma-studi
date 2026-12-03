import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Layers, Play } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardText, CardTitle } from "@/components/ui/card";
import { MiniBars } from "@/components/ui/mini-bars";
import { PageHeader } from "@/components/ui/page-header";
import { Star } from "@/components/ui/star";
import { cn } from "@/lib/cn";
import { NEON_BG, isNeonColor } from "@/lib/colors";
import { isoDaysAgo, todayInZone } from "@/lib/core/dates";
import { buildQueue, deckCounts } from "@/lib/core/srs";
import { dailyTotals } from "@/lib/core/stats";
import { newCardsDoneToday, startOfDayIso } from "@/lib/flashcards";

export const metadata: Metadata = { title: "Flashcard" };

export default async function FlashcardsPage() {
  const profile = await getProfile();
  const { supabase } = await requireUser();
  const today = todayInZone(profile.timezone);

  const [examsRes, cardsRes, reviewsRes, newDone] = await Promise.all([
    supabase.from("exams").select("id, name, color, status, kind, year").eq("kind", "esame").order("year").order("name"),
    supabase.from("flashcards").select("id, exam_id, state, due_on, created_at"),
    supabase.from("flashcard_reviews").select("reviewed_at, rating").gte("reviewed_at", isoDaysAgo(8)),
    newCardsDoneToday(startOfDayIso(today, profile.timezone)),
  ]);
  const cards = cardsRes.data ?? [];
  const queue = buildQueue(cards, today, profile.flashcards_new_per_day, newDone);
  const reviews = reviewsRes.data ?? [];
  // ogni ripasso vale 1 nel grafico (MiniBars mostra "secondi": qui contiamo le carte)
  const week = dailyTotals(reviews.map((r) => ({ started_at: r.reviewed_at, duration_sec: 1 })), today, profile.timezone, 7);
  const weekCount = week.reduce((a, d) => a + d.sec, 0);
  const good = reviews.filter((r) => r.rating >= 3).length;

  const decks = (examsRes.data ?? [])
    .map((e) => {
      const own = cards.filter((c) => c.exam_id === e.id);
      const q = queue.filter((c) => c.exam_id === e.id).length;
      return { ...e, counts: deckCounts(own, today), queue: q };
    })
    .sort((a, b) => b.counts.total - a.counts.total || (a.status === "sostenuto" ? 1 : 0) - (b.status === "sostenuto" ? 1 : 0));
  const withCards = decks.filter((d) => d.counts.total > 0);
  const empty = decks.filter((d) => d.counts.total === 0 && d.status !== "sostenuto");

  return (
    <>
      <PageHeader title="Flashcard" subtitle="Ripetizione spaziata: ogni giorno solo le carte che stai per dimenticare" />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Card tone="yellow" className="relative col-span-2 overflow-hidden">
          <Star className="absolute right-4 top-4 size-12 text-black" points={8} inner={0.1} />
          <p className="text-sm font-bold">Da ripassare oggi</p>
          <p className="mt-1 flex items-baseline gap-2">
            <span className="text-5xl font-extrabold leading-none tracking-tight">{queue.length}</span>
            <span className="text-lg font-bold">{queue.length === 1 ? "carta" : "carte"}</span>
          </p>
          <CardText className="mt-2">
            {queue.filter((c) => c.state !== "nuova").length} da ripassare · {queue.filter((c) => c.state === "nuova").length} {queue.filter((c) => c.state === "nuova").length === 1 ? "nuova" : "nuove"} (max {profile.flashcards_new_per_day} al giorno)
          </CardText>
          {queue.length ? (
            <ButtonLink href="/flashcard/ripasso" variant="dark" className="mt-4">
              <Play className="size-4 fill-current" /> Inizia ripasso
            </ButtonLink>
          ) : (
            <p className="mt-4 text-sm font-bold">{cards.length ? "Tutto fatto per oggi 🎉" : "Crea le tue prime carte da un mazzo qui sotto."}</p>
          )}
        </Card>

        <Card tone="blue">
          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
            <CardTitle className="text-lg">Settimana</CardTitle>
            <span className="text-sm font-extrabold">{weekCount} carte</span>
          </div>
          <MiniBars
            days={week}
            today={today}
            height="h-16"
            className="mt-3"
            label="Carte ripassate negli ultimi 7 giorni"
            format={(n) => `${n} carte`}
            min={10}
          />
        </Card>

        <Card tone="green">
          <CardTitle className="text-lg">Memoria</CardTitle>
          <p className="mt-2 text-3xl font-extrabold leading-none">{reviews.length ? `${Math.round((good / reviews.length) * 100)}%` : "—"}</p>
          <p className="mt-1 text-xs font-semibold opacity-70">risposte Bene o Facile negli ultimi 7 giorni</p>
          <p className="mt-3 text-sm font-bold">{cards.length} {cards.length === 1 ? "carta" : "carte"} in tutto</p>
        </Card>
      </div>

      <h2 className="mb-3 mt-8 text-xl font-bold">I tuoi mazzi</h2>
      {withCards.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {withCards.map((d) => (
            <li key={d.id}>
              <Card tone="outline" className="flex h-full flex-col gap-3">
                <div className="flex items-start gap-3">
                  <span className={cn("mt-1 size-3 shrink-0 rounded-full", isNeonColor(d.color) ? NEON_BG[d.color] : "bg-white")} aria-hidden />
                  <div className="min-w-0">
                    <p className="font-bold leading-tight">{d.name}</p>
                    <p className="mt-1 text-xs text-muted">
                      {d.counts.total} {d.counts.total === 1 ? "carta" : "carte"} · {d.counts.fresh} {d.counts.fresh === 1 ? "nuova" : "nuove"} · {d.counts.due} da ripassare
                    </p>
                  </div>
                </div>
                <div className="mt-auto flex gap-2">
                  {d.queue > 0 && (
                    <ButtonLink href={`/flashcard/ripasso?esame=${d.id}`} className="h-10 flex-1">
                      <Play className="size-4 fill-current" /> Ripassa {d.queue}
                    </ButtonLink>
                  )}
                  <ButtonLink href={`/flashcard/${d.id}`} variant="outline" className={cn("h-10", d.queue > 0 ? "" : "flex-1")}>
                    Apri <ArrowRight className="size-4" />
                  </ButtonLink>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {empty.length > 0 && (
        <>
          {withCards.length > 0 && <p className="mb-2 mt-6 text-sm font-bold text-muted">Esami senza carte</p>}
          <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line">
            {empty.map((d) => (
              <li key={d.id}>
                <Link href={`/flashcard/${d.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-surface-2">
                  <span className={cn("size-2.5 shrink-0 rounded-full", isNeonColor(d.color) ? NEON_BG[d.color] : "bg-white")} aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold">{d.name}</span>
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-muted">
                    <Layers className="size-3.5" /> Crea carte
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
