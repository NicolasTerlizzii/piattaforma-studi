import { describe, expect, it } from "vitest";
import { dailyTotals, realCoefficient, studyStreak } from "@/lib/core/stats";

const s = (iso: string, sec: number) => ({ started_at: iso, duration_sec: sec });

describe("statistiche", () => {
  it("totali giornalieri nel fuso di Roma", () => {
    const days = dailyTotals([s("2026-11-29T23:30:00Z", 600), s("2026-11-30T10:00:00Z", 300)], "2026-11-30", "Europe/Rome", 3);
    expect(days).toEqual([
      { date: "2026-11-28", sec: 0 },
      { date: "2026-11-29", sec: 0 },
      { date: "2026-11-30", sec: 900 },
    ]);
  });

  it("serie di giorni consecutivi", () => {
    const list = [s("2026-11-28T10:00:00Z", 1200), s("2026-11-29T10:00:00Z", 1200)];
    expect(studyStreak(list, "2026-11-30", "Europe/Rome")).toBe(2);
    expect(studyStreak([...list, s("2026-11-30T10:00:00Z", 1200)], "2026-11-30", "Europe/Rome")).toBe(3);
    expect(studyStreak(list, "2026-12-02", "Europe/Rome")).toBe(0);
  });

  it("coefficiente reale", () => {
    const lessons = [
      { id: "a", duration_sec: 3600, completed_at: "x" },
      { id: "b", duration_sec: 3600, completed_at: "x" },
      { id: "c", duration_sec: 3600, completed_at: null },
    ];
    const sessions = [
      { lesson_id: "a", duration_sec: 4800 },
      { lesson_id: "b", duration_sec: 4800 },
      { lesson_id: "c", duration_sec: 9999 },
    ];
    // video a 1,5x = 40 min ciascuna; studio 80 min → 2x
    expect(realCoefficient(lessons, sessions, 1.5)).toEqual({ value: 2, lessons: 2 });
    expect(realCoefficient(lessons, sessions.slice(0, 1), 1.5)).toBeNull();
  });
});
