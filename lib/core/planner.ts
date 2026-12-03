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
  /** quota della giornata (1–100); null = precedenza all'appello più vicino. Solo in modalità automatica */
  sharePct: number | null;
  /** ritmo: automatico (disponibilità), N lezioni intere al giorno o N minuti al giorno */
  pace?: Pace;
  units: PlanUnit[];
};

export type Pace = { mode: "auto" } | { mode: "lezioni"; count: number } | { mode: "ore"; minutes: number };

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
  /** ultimo giorno con nuove lezioni pianificate (null se non c'è nulla) */
  finishDate: string | null;
  /** ritmo minimo per finire in tempo: lezioni al giorno (ritmo a lezioni) o minuti al giorno (altrimenti) */
  neededPerDay: number | null;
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
  tasks: { id: string; duration_min: number | null; completed_at: string | null }[],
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
    // le attività senza tempo sono solo da spuntare: fuori dal piano
    if (!t.completed_at && t.duration_min) units.push({ kind: "attivita", taskId: t.id, minutes: t.duration_min });
  }
  return units;
}

/**
 * Distribuisce il lavoro sui giorni da `today` all'appello.
 * - Gli ultimi `reviewDays` giorni prima dell'appello sono solo ripasso.
 * - Esami a ritmo fisso ("N lezioni" intere o "N minuti" al giorno) prendono la loro quota in ogni giorno di studio,
 *   anche oltre la disponibilità; gli esami automatici si dividono ciò che resta della disponibilità
 *   (con le quote %, o precedenza all'appello più vicino).
 * - Un giorno con disponibilità 0 (riposo o giorno libero) resta libero per tutti.
 * - `doneToday` sono minuti e attività già completati oggi per ogni piano (non si ripianificano).
 */
export function planSchedule(input: {
  today: string;
  capacity: (date: string) => number;
  /** orario d'inizio dello studio in quella data ("HH:MM"); default 15:00 */
  startTime?: (date: string) => string;
  /** minuti già completati oggi in totale */
  usedToday?: number;
  /** già completato oggi, per piano */
  doneToday?: Map<string, { minutes: number; count: number }>;
  exams: PlanExam[];
}): { items: PlannedItem[]; feasibility: Feasibility[] } {
  const { today, capacity, usedToday = 0 } = input;
  const doneToday = input.doneToday ?? new Map<string, { minutes: number; count: number }>();
  const startTime = input.startTime ?? (() => "15:00");
  const exams = input.exams
    .filter((e) => daysBetween(today, e.examDate) > 0)
    .map((e) => {
      const lessonUnits = e.units.filter((u) => u.kind === "lezione");
      return {
        ...e,
        pace: e.pace ?? ({ mode: "auto" } as Pace),
        units: e.units.map((u) => ({ ...u })),
        lastStudyDay: addDays(e.examDate, -e.reviewDays - 1),
        reviewStart: addDays(e.examDate, -e.reviewDays),
        required: e.units.reduce((a, u) => a + u.minutes, 0),
        requiredUnits: e.units.length,
        avgUnitMin: lessonUnits.length ? Math.round(lessonUnits.reduce((a, u) => a + u.minutes, 0) / lessonUnits.length) : 60,
        scheduled: 0,
        finishDate: null as string | null,
      };
    });

  const items: PlannedItem[] = [];
  if (!exams.length) return { items, feasibility: [] };
  const lastDate = exams.reduce((max, e) => (e.examDate > max ? e.examDate : max), exams[0].examDate);
  type E = (typeof exams)[number];
  const isFixed = (e: E) => e.pace.mode !== "auto";

  for (let date = today; date < lastDate; date = addDays(date, 1)) {
    const dayMinutes = capacity(date);
    if (dayMinutes <= 0) continue; // riposo o giorno libero, per tutti
    let cap = Math.max(0, dayMinutes - (date === today ? usedToday : 0));
    let position = 0;
    const push = (e: E, item: Omit<PlannedItem, "planId" | "examId" | "date" | "position" | "startTime">) => {
      items.push({ planId: e.planId, examId: e.examId, date, position: position++, startTime: null, ...item });
      if (item.kind !== "ripasso") e.finishDate = date;
    };
    const done = (e: E) => (date === today ? (doneToday.get(e.planId) ?? { minutes: 0, count: 0 }) : { minutes: 0, count: 0 });

    /** Prossima unità pianificabile oggi: prima quelle rinviate proprio a oggi, poi le altre senza rinvio futuro */
    const pick = (e: E, onlyPinned: boolean) => {
      const pinned = e.units.findIndex((u) => u.notBefore === date);
      if (pinned >= 0 || onlyPinned) return pinned;
      return e.units.findIndex((u) => !u.notBefore || u.notBefore <= date);
    };
    const pushUnit = (e: E, u: PlanUnit, minutes = u.minutes, endSec?: number | null) => {
      if (u.kind === "lezione") push(e, { kind: "lezione", lessonId: u.lessonId, taskId: null, minutes, startSec: u.startSec, endSec: endSec === undefined ? u.endSec : endSec });
      else push(e, { kind: "attivita", lessonId: null, taskId: u.taskId, minutes, startSec: null, endSec: null });
    };

    /** Riempie fino a `budget` minuti, spezzando le lezioni lunghe (modalità automatica e "ore") */
    const allocate = (e: E, budget: number, onlyPinned = false): number => {
      let used = 0;
      while (budget - used > 0) {
        const idx = pick(e, onlyPinned);
        if (idx < 0) break;
        const u = e.units[idx];
        const free = budget - used;
        if (u.minutes <= free) {
          pushUnit(e, u);
          used += u.minutes;
          e.units.splice(idx, 1);
        } else if (free >= MIN_CHUNK) {
          if (u.kind === "lezione") {
            let endSec: number | null = null;
            if (u.startSec !== null && u.endSec !== null) endSec = u.startSec + Math.round(((u.endSec - u.startSec) * free) / u.minutes);
            pushUnit(e, u, free, endSec);
            e.units[idx] = { ...u, minutes: u.minutes - free, startSec: endSec, notBefore: undefined };
          } else {
            pushUnit(e, u, free);
            e.units[idx] = { ...u, minutes: u.minutes - free, notBefore: undefined };
          }
          used += free;
        } else break;
      }
      e.scheduled += used;
      return used;
    };

    /** Ritmo "N lezioni": unità intere, mai spezzate */
    const allocateCount = (e: E, count: number): number => {
      let used = 0;
      for (let n = 0; n < count; n++) {
        const idx = pick(e, false);
        if (idx < 0) break;
        const u = e.units[idx];
        pushUnit(e, u);
        used += u.minutes;
        e.units.splice(idx, 1);
      }
      e.scheduled += used;
      return used;
    };

    // 1) Ripasso finale
    const reviewing = exams.filter((e) => date >= e.reviewStart && date < e.examDate);
    for (const e of reviewing.filter(isFixed)) {
      const quota = e.pace.mode === "ore" ? e.pace.minutes : e.pace.mode === "lezioni" ? e.pace.count * e.avgUnitMin : 0;
      const left = Math.max(0, quota - done(e).minutes);
      if (left > 0) push(e, { kind: "ripasso", lessonId: null, taskId: null, minutes: Math.min(left, 1440), startSec: null, endSec: null });
      cap = Math.max(0, cap - left);
    }
    const autoReviewing = reviewing.filter((e) => !isFixed(e));

    const studying = exams.filter((e) => date <= e.lastStudyDay && e.units.length).sort((a, b) => a.examDate.localeCompare(b.examDate));

    // 2) Esami a ritmo fisso: la loro quota (le attività rinviate a oggi ne fanno parte)
    // (il tempo usato si toglie dalla disponibilità rimasta per gli esami automatici)
    for (const e of studying.filter(isFixed)) {
      let used = 0;
      if (e.pace.mode === "lezioni") used = allocateCount(e, Math.max(0, e.pace.count - done(e).count));
      else if (e.pace.mode === "ore") used = allocate(e, Math.max(0, e.pace.minutes - done(e).minutes));
      cap = Math.max(0, cap - used);
    }

    // 3) Esami automatici: ciò che resta della disponibilità
    if (autoReviewing.length) {
      const each = Math.floor(cap / autoReviewing.length);
      if (each > 0) for (const e of autoReviewing) push(e, { kind: "ripasso", lessonId: null, taskId: null, minutes: Math.min(each, 1440), startSec: null, endSec: null });
      continue;
    }
    const auto = studying.filter((e) => !isFixed(e));
    if (!auto.length) continue;

    // rinviati a oggi prima di tutto
    for (const e of auto) {
      if (cap <= 0) break;
      cap -= allocate(e, cap, true);
    }
    if (auto.some((e) => e.sharePct)) {
      const fixedPct = auto.reduce((a, e) => a + (e.sharePct ?? 0), 0);
      const without = auto.filter((e) => !e.sharePct).length;
      const rest = without ? Math.max(0, 100 - fixedPct) / without : 0;
      const weights = auto.map((e) => e.sharePct ?? rest);
      const total = weights.reduce((a, w) => a + w, 0) || 1;
      let left = cap;
      auto.forEach((e, i) => {
        left -= allocate(e, Math.floor((cap * weights[i]) / total));
      });
      cap = left;
    }
    // avanzo (o tutta la giornata, senza quote): precedenza all'appello più vicino
    for (const e of auto) {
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
    const days = Math.max(1, studyDays);
    const neededPerDay =
      e.pace.mode === "lezioni" ? Math.ceil(e.requiredUnits / days) : e.required > 0 ? Math.ceil(e.required / days) : null;
    return {
      planId: e.planId,
      examId: e.examId,
      lastStudyDay: e.lastStudyDay,
      requiredMin: e.required,
      scheduledMin: e.scheduled,
      missingMin,
      studyDays,
      extraPerDay: missingMin > 0 ? Math.ceil(missingMin / days) : null,
      estimatedLessons: input.exams.find((x) => x.planId === e.planId)!.units.filter((u) => u.kind === "lezione" && u.estimated).length,
      finishDate: e.finishDate,
      neededPerDay,
    };
  });

  return { items, feasibility };
}

/** Valida il ritmo scelto nel modulo: lezioni 1–20 al giorno, oppure minuti 15–720 (passi di 15) */
export function parsePace(
  mode: string,
  rawValue: unknown,
): { ok: true; pace_mode: "auto" | "lezioni" | "ore"; pace_value: number | null } | { ok: false; error: string } {
  if (mode === "auto" || !mode) return { ok: true, pace_mode: "auto", pace_value: null };
  const v = Number(rawValue);
  if (mode === "lezioni") {
    if (!Number.isInteger(v) || v < 1 || v > 20) return { ok: false, error: "Le lezioni al giorno devono essere tra 1 e 20." };
    return { ok: true, pace_mode: "lezioni", pace_value: v };
  }
  if (mode === "ore") {
    if (!Number.isInteger(v) || v < 15 || v > 720 || v % 15 !== 0) return { ok: false, error: "Il tempo al giorno deve essere tra 15 minuti e 12 ore (passi di 15 minuti)." };
    return { ok: true, pace_mode: "ore", pace_value: v };
  }
  return { ok: false, error: "Ritmo non valido." };
}
