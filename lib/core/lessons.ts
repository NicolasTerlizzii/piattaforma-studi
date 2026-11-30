import { parseDuration } from "./time";

export type ParsedLesson = { title: string; durationSec: number | null };
export type ParseError = { line: number; text: string; reason: string };

/**
 * Converte un elenco incollato in lezioni: una riga per lezione, durata in fondo (facoltativa).
 * Esempi validi:
 *   "Lezione 1 - Introduzione 1:32:10"
 *   "Lezione 2 – Limiti (45:20)"
 *   "3. Derivate	1h 10m"
 *   "Integrali, 52 min"
 */
export function parseLessonList(text: string): { lessons: ParsedLesson[]; errors: ParseError[] } {
  const lessons: ParsedLesson[] = [];
  const errors: ParseError[] = [];
  const DURATION_AT_END =
    /[\s,;|\-–—(\[]*[(\[]?\s*((?:\d{1,3}:[0-5]?\d(?::[0-5]?\d)?)|(?:\d+(?:[.,]\d+)?\s*h(?:\s*\d+\s*(?:m|min)?)?)|(?:\d+\s*(?:m|min|minuti)))\s*[)\]]?\s*$/i;

  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const match = DURATION_AT_END.exec(line);
    if (!match) {
      // Solo titolo: la durata si potrà aggiungere dopo
      if (line.length > 300) {
        errors.push({ line: i + 1, text: line, reason: "Titolo troppo lungo (max 300 caratteri)" });
        return;
      }
      lessons.push({ title: line, durationSec: null });
      return;
    }
    const durationSec = parseDuration(match[1].replace(/\s+/g, " "));
    if (!durationSec) {
      errors.push({ line: i + 1, text: line, reason: "Durata non valida" });
      return;
    }
    const title = line.slice(0, match.index).replace(/[\s,;|\-–—:]+$/, "").trim() || `Lezione ${lessons.length + 1}`;
    if (title.length > 300) {
      errors.push({ line: i + 1, text: line, reason: "Titolo troppo lungo (max 300 caratteri)" });
      return;
    }
    lessons.push({ title, durationSec });
  });

  return { lessons, errors };
}

export type LessonProgress = { duration_sec: number | null; progress_sec: number; completed_at: string | null };

/** Secondi visti: tutta la durata se completata, altrimenti il minuto raggiunto (0 se la durata non è nota) */
export function watchedSec(l: LessonProgress): number {
  if (l.duration_sec === null) return 0;
  return l.completed_at ? l.duration_sec : Math.min(l.progress_sec, l.duration_sec);
}

/**
 * Avanzamento di un esame. Se tutte le lezioni hanno la durata il rapporto è sul tempo,
 * altrimenti sul numero di lezioni viste (`byCount`).
 */
export function examProgress(lessons: LessonProgress[]) {
  const known = lessons.filter((l) => l.duration_sec !== null);
  const totalSec = known.reduce((a, l) => a + (l.duration_sec ?? 0), 0);
  const watched = known.reduce((a, l) => a + watchedSec(l), 0);
  const completedCount = lessons.filter((l) => l.completed_at).length;
  const missingDuration = lessons.length - known.length;
  const byCount = missingDuration > 0;
  return {
    totalSec,
    watchedSec: watched,
    remainingSec: totalSec - watched,
    ratio: byCount ? (lessons.length ? completedCount / lessons.length : 0) : totalSec ? watched / totalSec : 0,
    completedCount,
    missingDuration,
    /** lezioni ancora da vedere senza durata */
    missingDurationOpen: lessons.filter((l) => l.duration_sec === null && !l.completed_at).length,
    byCount,
  };
}

/** Minuti di studio reale per guardare `videoSec` di video a velocità `speed` con coefficiente `coefficient` */
export function studyMinutes(videoSec: number, speed: number, coefficient: number): number {
  return Math.round((videoSec / 60 / speed) * coefficient);
}
