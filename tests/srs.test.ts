import { describe, expect, it } from "vitest";
import { buildQueue, deckCounts, intervalLabel, previewIntervals, schedule, type CardSchedule } from "@/lib/core/srs";

const today = "2026-12-01";
const fresh: CardSchedule = { state: "nuova", due_on: null, interval_days: 0, ease: 2.5, reps: 0, lapses: 0 };

describe("schedule: carte nuove e in apprendimento", () => {
  it("Di nuovo resta in coda oggi", () => {
    expect(schedule(fresh, 1, today)).toMatchObject({ state: "in_apprendimento", due_on: today, interval_days: 0, reps: 1 });
  });
  it("Bene: 1 giorno, poi 3 giorni e passa in ripasso", () => {
    const a = schedule(fresh, 3, today);
    expect(a).toMatchObject({ state: "in_apprendimento", interval_days: 1, due_on: "2026-12-02" });
    expect(schedule(a, 3, "2026-12-02")).toMatchObject({ state: "ripasso", interval_days: 3, due_on: "2026-12-05" });
  });
  it("dopo Di nuovo, Bene riparte da 1 giorno", () => {
    const again = schedule(fresh, 1, today);
    expect(schedule(again, 3, today)).toMatchObject({ state: "in_apprendimento", interval_days: 1 });
  });
  it("Facile: 4 giorni e subito in ripasso", () => {
    expect(schedule(fresh, 4, today)).toMatchObject({ state: "ripasso", interval_days: 4 });
  });
});

describe("schedule: carte in ripasso", () => {
  const review: CardSchedule = { state: "ripasso", due_on: today, interval_days: 10, ease: 2.5, reps: 5, lapses: 0 };
  it("Bene moltiplica per l'ease", () => {
    expect(schedule(review, 3, today)).toMatchObject({ interval_days: 25, ease: 2.5 });
  });
  it("Difficile ×1,2 e abbassa l'ease", () => {
    expect(schedule(review, 2, today)).toMatchObject({ interval_days: 12, ease: 2.35 });
  });
  it("Facile ×ease×1,3 e alza l'ease", () => {
    expect(schedule(review, 4, today)).toMatchObject({ interval_days: 33, ease: 2.65 });
  });
  it("Di nuovo: errore, 1 giorno, torna in apprendimento", () => {
    expect(schedule(review, 1, today)).toMatchObject({ state: "in_apprendimento", interval_days: 1, lapses: 1, ease: 2.3 });
  });
  it("ease minima 1,3 e intervallo massimo 365", () => {
    expect(schedule({ ...review, ease: 1.35 }, 1, today).ease).toBe(1.3);
    expect(schedule({ ...review, interval_days: 300 }, 4, today).interval_days).toBe(365);
  });
  it("l'intervallo cresce sempre di almeno un giorno", () => {
    expect(schedule({ ...review, interval_days: 1, ease: 1.3 }, 2, today).interval_days).toBe(2);
  });
});

describe("etichette e coda", () => {
  it("etichette", () => {
    expect([0, 1, 3, 14, 60, 400].map(intervalLabel)).toEqual(["ora", "1 g", "3 g", "2 sett", "2 mesi", "1 anno"]);
    expect(previewIntervals(fresh, today)).toEqual({ 1: "ora", 2: "1 g", 3: "1 g", 4: "4 g" });
  });
  it("coda: prima le scadute, poi al massimo N nuove", () => {
    const cards = [
      { id: "n1", state: "nuova" as const, due_on: null, created_at: "1" },
      { id: "n2", state: "nuova" as const, due_on: null, created_at: "2" },
      { id: "n3", state: "nuova" as const, due_on: null, created_at: "3" },
      { id: "r1", state: "ripasso" as const, due_on: "2026-11-30", created_at: "0" },
      { id: "r2", state: "ripasso" as const, due_on: "2026-12-10", created_at: "0" },
      { id: "l1", state: "in_apprendimento" as const, due_on: "2026-11-29", created_at: "0" },
    ];
    expect(buildQueue(cards, today, 3, 1).map((c) => c.id)).toEqual(["l1", "r1", "n1", "n2"]);
    expect(buildQueue(cards, today, 2, 5).map((c) => c.id)).toEqual(["l1", "r1"]);
    expect(deckCounts(cards, today)).toEqual({ total: 6, fresh: 3, due: 2 });
  });
});
