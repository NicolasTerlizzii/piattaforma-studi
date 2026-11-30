"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { ButtonLink, Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ThinProgress } from "@/components/ui/progress-track";
import { cn } from "@/lib/cn";
import { NEON_BG, isNeonColor } from "@/lib/colors";
import { previewIntervals, RATING_LABEL, schedule, type CardSchedule, type Rating } from "@/lib/core/srs";
import { finishReview, reviewCard } from "../actions";
import { CardHtml } from "../card-html";

export type ReviewCard = {
  id: string;
  examName: string;
  color: string;
  frontHtml: string;
  backHtml: string;
  frontImage: string | null;
  backImage: string | null;
  sched: CardSchedule;
};

const RATING_STYLE: Record<Rating, string> = {
  1: "bg-neon-pink text-black",
  2: "bg-neon-yellow text-black",
  3: "bg-neon-green text-black",
  4: "bg-neon-blue text-black",
};

export function ReviewSession({ cards, today, examId }: { cards: ReviewCard[]; today: string; examId: string | null }) {
  const [queue, setQueue] = useState(cards);
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(0);
  const [tally, setTally] = useState<Record<Rating, number>>({ 1: 0, 2: 0, 3: 0, 4: 0 });
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const finished = useRef(false);
  const total = cards.length;
  const current = queue[0];

  useEffect(() => {
    if (!current && total > 0 && !finished.current) {
      finished.current = true;
      void finishReview(examId);
    }
  }, [current, total, examId]);

  const rate = useCallback(
    (rating: Rating) => {
      if (!current || !flipped) return;
      const next = schedule(current.sched, rating, today);
      start(async () => {
        const res = await reviewCard(current.id, rating);
        if (res && "error" in res && res.error) setError(res.error);
      });
      setTally((t) => ({ ...t, [rating]: t[rating] + 1 }));
      setFlipped(false);
      setQueue((q) => {
        const rest = q.slice(1);
        // "Di nuovo": la carta torna in fondo alla coda di oggi
        return next.interval_days === 0 ? [...rest, { ...current, sched: next }] : rest;
      });
      if (next.interval_days > 0) setDone((d) => d + 1);
    },
    [current, flipped, today],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName)) return;
      if ((e.key === " " || e.key === "Enter") && !flipped) {
        e.preventDefault();
        setFlipped(true);
      } else if (flipped && ["1", "2", "3", "4"].includes(e.key)) {
        rate(Number(e.key) as Rating);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [flipped, rate]);

  if (!total) {
    return (
      <Card tone="green" className="max-w-xl space-y-3">
        <p className="text-xl font-bold">Niente da ripassare 🎉</p>
        <p className="text-sm">Hai finito le carte di oggi. Torna domani, oppure aggiungi nuove carte a un mazzo.</p>
        <ButtonLink href={examId ? `/flashcard/${examId}` : "/flashcard"} variant="dark">
          Torna ai mazzi
        </ButtonLink>
      </Card>
    );
  }

  if (!current) {
    const answers = tally[1] + tally[2] + tally[3] + tally[4];
    return (
      <Card tone="yellow" className="max-w-xl space-y-4">
        <p className="text-2xl font-extrabold">Ripasso finito!</p>
        <p className="text-sm">
          {total} carte · {answers} risposte · {answers ? Math.round(((tally[3] + tally[4]) / answers) * 100) : 0}% Bene o Facile
        </p>
        <ul className="grid grid-cols-4 gap-2 text-center text-xs font-bold">
          {([1, 2, 3, 4] as Rating[]).map((r) => (
            <li key={r} className="rounded-2xl bg-black/10 py-2">
              <p className="text-lg">{tally[r]}</p>
              {RATING_LABEL[r]}
            </li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-2">
          <ButtonLink href={examId ? `/flashcard/${examId}` : "/flashcard"} variant="dark">
            Torna ai mazzi
          </ButtonLink>
        </div>
      </Card>
    );
  }

  const intervals = previewIntervals(current.sched, today);
  const tone = isNeonColor(current.color) ? NEON_BG[current.color] : "bg-white";

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-bold">
            {Math.min(done + 1, total)}/{total}
          </span>
          <span className="text-muted">{queue.length - 1 > 0 ? `ancora ${queue.length - 1} in coda` : "ultima carta"}</span>
        </div>
        <ThinProgress value={done / total} />
      </div>

      <div
        role={flipped ? undefined : "button"}
        tabIndex={flipped ? undefined : 0}
        onClick={() => setFlipped(true)}
        aria-label={flipped ? undefined : "Mostra la risposta"}
        className={cn("block w-full rounded-[var(--radius-card)] text-left", !flipped && "cursor-pointer")}
      >
        <Card tone="outline" className="min-h-72 space-y-4 p-6">
          <p className="flex items-center gap-2 text-xs font-bold text-muted">
            <span className={cn("size-2.5 rounded-full", tone)} aria-hidden />
            {current.examName}
            {current.sched.state === "nuova" && <span className="rounded-full bg-neon-blue px-2 py-0.5 text-black">nuova</span>}
          </p>
          <div className="text-xl font-semibold leading-snug">
            {current.frontHtml && <CardHtml html={current.frontHtml} />}
            {current.frontImage && (
              // eslint-disable-next-line @next/next/no-img-element -- URL firmato temporaneo dello storage privato
              <img src={current.frontImage} alt="Immagine della domanda" className="mt-3 max-h-64 rounded-2xl" />
            )}
          </div>
          {flipped ? (
            <div className="border-t border-line pt-4 text-base leading-relaxed">
              {current.backHtml && <CardHtml html={current.backHtml} />}
              {current.backImage && (
                // eslint-disable-next-line @next/next/no-img-element -- URL firmato temporaneo dello storage privato
                <img src={current.backImage} alt="Immagine della risposta" className="mt-3 max-h-64 rounded-2xl" />
              )}
            </div>
          ) : (
            <p className="pt-6 text-center text-sm text-muted">Tocca la carta o premi Spazio per vedere la risposta</p>
          )}
        </Card>
      </div>

      {flipped ? (
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Quanto la ricordavi?">
          {([1, 2, 3, 4] as Rating[]).map((r) => (
            <button key={r} type="button" onClick={() => rate(r)} className={cn("flex flex-col items-center rounded-2xl py-3 text-sm font-bold transition-transform active:scale-95", RATING_STYLE[r])}>
              {RATING_LABEL[r]}
              <span className="text-xs font-semibold opacity-70">{intervals[r]}</span>
            </button>
          ))}
        </div>
      ) : (
        <Button onClick={() => setFlipped(true)} className="w-full">
          <RotateCcw className="size-4" /> Mostra risposta
        </Button>
      )}
      <p className="hidden text-center text-xs text-muted sm:block">Tastiera: Spazio per girare · 1 Di nuovo · 2 Difficile · 3 Bene · 4 Facile</p>
      {error && <p className="text-center text-sm font-semibold text-neon-pink">{error}</p>}
    </div>
  );
}
