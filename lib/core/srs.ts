import { addDays } from "./planner";

/**
 * Ripetizione spaziata: variante di SM-2 come in Anki.
 * 1 = Di nuovo · 2 = Difficile · 3 = Bene · 4 = Facile
 */
export type Rating = 1 | 2 | 3 | 4;
export type CardState = "nuova" | "in_apprendimento" | "ripasso";

export type CardSchedule = {
  state: CardState;
  due_on: string | null;
  interval_days: number;
  ease: number;
  reps: number;
  lapses: number;
};

export const RATING_LABEL: Record<Rating, string> = { 1: "Di nuovo", 2: "Difficile", 3: "Bene", 4: "Facile" };

export const MIN_EASE = 1.3;
export const MAX_EASE = 5;
export const MAX_INTERVAL = 365;

const round2 = (n: number) => Math.round(n * 100) / 100;
const clampEase = (n: number) => round2(Math.min(MAX_EASE, Math.max(MIN_EASE, n)));

/** Nuovo stato della carta dopo una risposta */
export function schedule(card: CardSchedule, rating: Rating, today: string): CardSchedule {
  const reps = card.reps + 1;
  const ease = Number(card.ease);
  const at = (days: number, state: CardState, patch: Partial<CardSchedule> = {}): CardSchedule => {
    const interval = Math.min(MAX_INTERVAL, Math.max(0, days));
    return { ...card, reps, state, interval_days: interval, due_on: addDays(today, interval), ease, ...patch };
  };

  if (card.state !== "ripasso") {
    switch (rating) {
      case 1:
        return at(0, "in_apprendimento");
      case 2:
        return at(1, "in_apprendimento");
      case 3:
        // il secondo "Bene" di fila (dopo un passo riuscito) porta la carta in ripasso
        return card.state === "in_apprendimento" && card.interval_days >= 1 ? at(3, "ripasso") : at(1, "in_apprendimento");
      case 4:
        return at(4, "ripasso");
    }
  }

  const prev = Math.max(1, card.interval_days);
  const grow = (factor: number) => Math.max(prev + 1, Math.round(prev * factor));
  switch (rating) {
    case 1:
      return at(1, "in_apprendimento", { lapses: card.lapses + 1, ease: clampEase(ease - 0.2) });
    case 2:
      return at(grow(1.2), "ripasso", { ease: clampEase(ease - 0.15) });
    case 3:
      return at(grow(ease), "ripasso");
    case 4:
      return at(grow(ease * 1.3), "ripasso", { ease: clampEase(ease + 0.15) });
  }
}

/** "ora", "1 g", "3 g", "2 sett", "3 mesi", "1 anno" */
export function intervalLabel(days: number): string {
  if (days <= 0) return "ora";
  if (days < 7) return `${days} g`;
  if (days < 30) return `${Math.round(days / 7)} sett`;
  if (days < 365) return `${Math.round(days / 30)} ${Math.round(days / 30) === 1 ? "mese" : "mesi"}`;
  return "1 anno";
}

/** Etichette da mostrare sotto i 4 pulsanti */
export function previewIntervals(card: CardSchedule, today: string): Record<Rating, string> {
  return {
    1: intervalLabel(schedule(card, 1, today).interval_days),
    2: intervalLabel(schedule(card, 2, today).interval_days),
    3: intervalLabel(schedule(card, 3, today).interval_days),
    4: intervalLabel(schedule(card, 4, today).interval_days),
  };
}

type QueueCard = { id: string; state: CardState; due_on: string | null; created_at: string };

/** Coda di oggi: prima le carte in scadenza (dalla più vecchia), poi al massimo N nuove */
export function buildQueue<T extends QueueCard>(cards: T[], today: string, newPerDay: number, newDoneToday: number): T[] {
  const due = cards
    .filter((c) => c.state !== "nuova" && c.due_on !== null && c.due_on <= today)
    .sort((a, b) => a.due_on!.localeCompare(b.due_on!) || a.created_at.localeCompare(b.created_at));
  const fresh = cards
    .filter((c) => c.state === "nuova")
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(0, Math.max(0, newPerDay - newDoneToday));
  return [...due, ...fresh];
}

/** Conteggi per un mazzo */
export function deckCounts(cards: QueueCard[], today: string) {
  return {
    total: cards.length,
    fresh: cards.filter((c) => c.state === "nuova").length,
    due: cards.filter((c) => c.state !== "nuova" && c.due_on !== null && c.due_on <= today).length,
  };
}
