import { todayInZone } from "./dates";
import { addDays } from "./planner";

type Session = { started_at: string; duration_sec: number };

/** Secondi di studio per giorno (fuso dell'utente) negli ultimi `days` giorni, dal più vecchio a oggi */
export function dailyTotals(sessions: Session[], today: string, timeZone: string, days: number) {
  const byDate = new Map<string, number>();
  for (const s of sessions) {
    const d = todayInZone(timeZone, new Date(s.started_at));
    byDate.set(d, (byDate.get(d) ?? 0) + s.duration_sec);
  }
  return Array.from({ length: days }, (_, i) => {
    const date = addDays(today, i - days + 1);
    return { date, sec: byDate.get(date) ?? 0 };
  });
}

/** Giorni consecutivi di studio fino a oggi (se oggi non hai ancora studiato, conta da ieri) */
export function studyStreak(sessions: Session[], today: string, timeZone: string): number {
  const dates = new Set(sessions.filter((s) => s.duration_sec >= 60).map((s) => todayInZone(timeZone, new Date(s.started_at))));
  let day = dates.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (dates.has(day)) {
    n++;
    day = addDays(day, -1);
  }
  return n;
}

/**
 * Coefficiente reale: tempo di studio registrato sulle lezioni completate
 * diviso per il tempo di video a velocità impostata. null se i dati sono pochi.
 */
export function realCoefficient(
  lessons: { id: string; duration_sec: number | null; completed_at: string | null }[],
  sessions: { lesson_id: string | null; duration_sec: number }[],
  speed: number,
): { value: number; lessons: number } | null {
  const done = new Map(lessons.filter((l) => l.completed_at && l.duration_sec).map((l) => [l.id, l.duration_sec!]));
  const studied = new Map<string, number>();
  for (const s of sessions) {
    if (s.lesson_id && done.has(s.lesson_id)) studied.set(s.lesson_id, (studied.get(s.lesson_id) ?? 0) + s.duration_sec);
  }
  if (studied.size < 2) return null;
  let video = 0;
  let real = 0;
  for (const [id, sec] of studied) {
    video += done.get(id)! / speed;
    real += sec;
  }
  if (video <= 0) return null;
  return { value: Math.round((real / video) * 100) / 100, lessons: studied.size };
}
