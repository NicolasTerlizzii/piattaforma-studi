import { daysBetween } from "./dates";
import { studyMinutes } from "./lessons";

/** Pezzo di lavoro ancora da fare, nell'ordine in cui va studiato */
export type PlanUnit =
  | {
      kind: "lezione";
      lessonId: string;
      /** minuti di studio reale (velocità e coefficiente già applicati) */
      minutes: number;
      /** tratto di video ancora da vedere, se la durata è nota */
      startSec: number | null;
      endSec: number | null;
      /** true se la durata non è nota e i minuti sono stimati */
      estimated: boolean;
      /** rinvio: non prima di questa data (e quel giorno ha la precedenza) */
      notBefore?: string;
    }
  | { kind: "attivita"; taskId: string; minutes: number; notBefore?: string };

export type PlanExam = {
  planId: string;
  examId: string;
  /** data dell'appello */
  examDate: string;
  reviewDays: number;
  /** quota della giornata (1–100); null = precedenza all'appello più vicino */
  sharePct: number | null;
  units: PlanUnit[];
};

export type PlannedItem = {
  planId: string;
  examId: string;
  date: string;
  kind: "lezione" | "attivita" | "ripasso";
  lessonId: string | null;
  taskId: string | null;
  minutes: number;
  startSec: number | null;
  endSec: number | null;
  position: number;
  /** orario d'inizio "HH:MM" (null se la giornata sfora la mezzanotte) */
  startTime: string | null;
};

export type Feasibility = {
  planId: string;
  examId: string;
  /** ultimo giorno con nuove lezioni (prima del ripasso) */
  lastStudyDay: string;
  requiredMin: number;
  scheduledMin: number;
  missingMin: number;
  /** giorni con disponibilità > 0 nella finestra di studio */
  studyDays: number;
  /** minuti in più al giorno che servirebbero per stare nei tempi */
  extraPerDay: number | null;
  estimatedLessons: number;
};

/** Sotto questa soglia un pezzo di lezione non viene spezzato (meglio rimandarlo) */
export const MIN_CHUNK = 15;

export function addDays(iso: string, n: number): string {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** 0 = lunedì, come nel database */
export function weekdayIndex(iso: string): number {
  return (new Date(`${iso}T12:00:00Z`).getUTCDay() + 6) % 7;
}

/** Orario d'inizio dello studio in una data ("HH:MM"): eccezione se presente, altrimenti quello del giorno della settimana */
export function startTimeFor(weekly: string[], exceptions: Map<string, string>) {
  return (date: string) => (exceptions.get(date) ?? weekly[weekdayIndex(date)] ?? "15:00").slice(0, 5);
}

/** Minuti disponibili in una data: eccezione se presente, altrimenti la disponibilità del giorno della settimana */
export function capacityFor(weekly: number[], exceptions: Map<string, number>) {
  return (date: string) => exceptions.get(date) ?? weekly[weekdayIndex(date)] ?? 0;
}

type LessonInput = {
  id: string;
  duration_sec: number | null;
  progress_sec: number;
  completed_at: string | null;
};

/**
 * Trasforma lezioni e attività aperte in unità da pianificare.
 * Le lezioni senza durata usano `fallbackLessonMin` minuti di video (stima).
 */
export function buildUnits(
  lessons: LessonInput[],
  tasks: { id: string; duration_min: number; completed_at: string | null }[],
  speed: number,
  coefficient: number,
  fallbackLessonMin: number,
): PlanUnit[] {
  const units: PlanUnit[] = [];
  for (const l of lessons) {
    if (l.completed_at) continue;
    if (l.duration_sec === null) {
      units.push({ kind: "lezione", lessonId: l.id, minutes: Math.max(1, studyMinutes(fallbackLessonMin * 60, speed, coefficient)), startSec: null, endSec: null, estimated: true });
      continue;
    }
    const start = Math.min(l.progress_sec, l.duration_sec);
    const remaining = l.duration_sec - start;
    if (remaining <= 0) continue;
    units.push({ kind: "lezione", lessonId: l.id, minutes: Math.max(1, studyMinutes(remaining, speed, coefficient)), startSec: start, endSec: l.duration_sec, estimated: false });
  }
  for (const t of tasks) {
    if (!t.completed_at) units.push({ kind: "attivita", taskId: t.id, minutes: t.duration_min });
  }
  return units;
}

/**
 * Distribuisce il lavoro sui giorni da `today` all'appello.
 * - Gli ultimi `reviewDays` giorni prima dell'appello sono solo ripasso.
 * - Senza quote, precedenza all'appello più vicino; con le quote, la giornata si divide e l'avanzo va all'appello più vicino.
 * - `usedToday` sono i minuti già completati oggi (non si ripianificano).
 */
export function planSchedule(input: {
  today: string;
  capacity: (date: string) => number;
  /** orario d'inizio dello studio in quella data ("HH:MM"); default 15:00 */
  startTime?: (date: string) => string;
  usedToday?: number;
  exams: PlanExam[];
}): { items: PlannedItem[]; feasibility: Feasibility[] } {
  const { today, capacity, usedToday = 0 } = input;
  const startTime = input.startTime ?? (() => "15:00");
  const exams = input.exams
    .filter((e) => daysBetween(today, e.examDate) > 0)
    .map((e) => ({
      ...e,
      units: e.units.map((u) => ({ ...u })),
      lastStudyDay: addDays(e.examDate, -e.reviewDays - 1),
      reviewStart: addDays(e.examDate, -e.reviewDays),
      required: e.units.reduce((a, u) => a + u.minutes, 0),
      scheduled: 0,
    }));

  const items: PlannedItem[] = [];
  if (!exams.length) return { items, feasibility: [] };
  const lastDate = exams.reduce((max, e) => (e.examDate > max ? e.examDate : max), exams[0].examDate);

  for (let date = today; date < lastDate; date = addDays(date, 1)) {
    let cap = Math.max(0, capacity(date) - (date === today ? usedToday : 0));
    if (cap <= 0) continue;
    let position = 0;
    const push = (e: (typeof exams)[number], item: Omit<PlannedItem, "planId" | "examId" | "date" | "position" | "startTime">) => {
      items.push({ planId: e.planId, examId: e.examId, date, position: position++, startTime: null, ...item });
    };

    // Giorni di ripasso: la giornata va agli esami in ripasso
    const reviewing = exams.filter((e) => date >= e.reviewStart && date < e.examDate);
    if (reviewing.length) {
      const each = Math.floor(cap / reviewing.length);
      if (each > 0) for (const e of reviewing) push(e, { kind: "ripasso", lessonId: null, taskId: null, minutes: Math.min(each, 1440), startSec: null, endSec: null });
      continue;
    }

    const studying = exams.filter((e) => date <= e.lastStudyDay && e.units.length).sort((a, b) => a.examDate.localeCompare(b.examDate));
    if (!studying.length) continue;

    /** Prossima unità pianificabile oggi: prima quelle rinviate proprio a oggi, poi le altre senza rinvio futuro */
    const pick = (e: (typeof exams)[number], onlyPinned: boolean) => {
      const pinned = e.units.findIndex((u) => u.notBefore === date);
      if (pinned >= 0 || onlyPinned) return pinned;
      return e.units.findIndex((u) => !u.notBefore || u.notBefore <= date);
    };

    const allocate = (e: (typeof exams)[number], budget: number, onlyPinned = false): number => {
      let used = 0;
      while (budget - used > 0) {
        const idx = pick(e, onlyPinned);
        if (idx < 0) break;
        const u = e.units[idx];
        const free = budget - used;
        if (u.minutes <= free) {
          if (u.kind === "lezione") push(e, { kind: "lezione", lessonId: u.lessonId, taskId: null, minutes: u.minutes, startSec: u.startSec, endSec: u.endSec });
          else push(e, { kind: "attivita", lessonId: null, taskId: u.taskId, minutes: u.minutes, startSec: null, endSec: null });
          used += u.minutes;
          e.units.splice(idx, 1);
        } else if (free >= MIN_CHUNK) {
          if (u.kind === "lezione") {
            let endSec: number | null = null;
            if (u.startSec !== null && u.endSec !== null) {
              endSec = u.startSec + Math.round(((u.endSec - u.startSec) * free) / u.minutes);
            }
            push(e, { kind: "lezione", lessonId: u.lessonId, taskId: null, minutes: free, startSec: u.startSec, endSec });
            e.units[idx] = { ...u, minutes: u.minutes - free, startSec: endSec, notBefore: undefined };
          } else {
            push(e, { kind: "attivita", lessonId: null, taskId: u.taskId, minutes: free, startSec: null, endSec: null });
            e.units[idx] = { ...u, minutes: u.minutes - free, notBefore: undefined };
          }
          used += free;
        } else break;
      }
      e.scheduled += used;
      return used;
    };

    // Le attività rinviate a oggi vengono prima di tutto, qualunque sia l'esame
    for (const e of studying) {
      if (cap <= 0) break;
      cap -= allocate(e, cap, true);
    }

    if (studying.some((e) => e.sharePct)) {
      const fixed = studying.reduce((a, e) => a + (e.sharePct ?? 0), 0);
      const without = studying.filter((e) => !e.sharePct).length;
      const rest = without ? Math.max(0, 100 - fixed) / without : 0;
      const weights = studying.map((e) => e.sharePct ?? rest);
      const total = weights.reduce((a, w) => a + w, 0) || 1;
      let left = cap;
      studying.forEach((e, i) => {
        left -= allocate(e, Math.floor((cap * weights[i]) / total));
      });
      cap = left;
    }
    // Avanzo (o tutta la giornata, senza quote): precedenza all'appello più vicino
    for (const e of studying) {
      if (cap <= 0) break;
      cap -= allocate(e, cap);
    }
  }

  // Orari: le attività di ogni giorno una dopo l'altra dall'orario d'inizio (oggi dopo quanto già fatto)
  const cursor = new Map<string, number>();
  for (const it of items) {
    if (!cursor.has(it.date)) {
      const [h, m] = startTime(it.date).split(":").map(Number);
      cursor.set(it.date, h * 60 + m + (it.date === today ? usedToday : 0));
    }
    const start = cursor.get(it.date)!;
    it.startTime = start + it.minutes <= 24 * 60 ? `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}` : null;
    cursor.set(it.date, start + it.minutes);
  }

  const feasibility = exams.map((e): Feasibility => {
    let studyDays = 0;
    for (let d = today; d <= e.lastStudyDay; d = addDays(d, 1)) {
      if (capacity(d) - (d === today ? usedToday : 0) > 0) studyDays++;
    }
    const missingMin = e.units.reduce((a, u) => a + u.minutes, 0);
    return {
      planId: e.planId,
      examId: e.examId,
      lastStudyDay: e.lastStudyDay,
      requiredMin: e.required,
      scheduledMin: e.scheduled,
      missingMin,
      studyDays,
      extraPerDay: missingMin > 0 ? Math.ceil(missingMin / Math.max(1, studyDays)) : null,
      estimatedLessons: input.exams.find((x) => x.planId === e.planId)!.units.filter((u) => u.kind === "lezione" && u.estimated).length,
    };
  });

  return { items, feasibility };
}
