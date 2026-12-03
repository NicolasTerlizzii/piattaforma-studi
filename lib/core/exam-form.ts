import { NEON_COLORS, type NeonColor } from "@/lib/colors";
import { parseDuration } from "./time";

type Ok<T> = { ok: true; value: T };
type Err = { ok: false; error: string };
type Result<T> = Ok<T> | Err;

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => {
  const v = str(f, k).replace(",", ".");
  return v === "" ? NaN : Number(v);
};
const bool = (f: FormData, k: string) => ["on", "true", "1"].includes(str(f, k));
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export type ExamInput = {
  name: string;
  code: string | null;
  cfu: number;
  year: number | null;
  semester: number | null;
  kind: "esame" | "idoneita";
  optional: boolean;
  color: NeonColor;
  speed: number;
  coefficient: number;
};

export function parseExamForm(f: FormData): Result<ExamInput> {
  const name = str(f, "name");
  const code = str(f, "code") || null;
  const cfu = num(f, "cfu");
  const year = str(f, "year") ? num(f, "year") : null;
  const semester = str(f, "semester") ? num(f, "semester") : null;
  const kind = str(f, "kind") === "idoneita" ? "idoneita" : "esame";
  const color = str(f, "color") as NeonColor;
  const speed = num(f, "speed");
  const coefficient = num(f, "coefficient");

  if (!name || name.length > 200) return { ok: false, error: "Inserisci il nome dell'esame (max 200 caratteri)." };
  if (code && code.length > 30) return { ok: false, error: "Il codice può avere al massimo 30 caratteri." };
  if (!Number.isInteger(cfu) || cfu < 1 || cfu > 60) return { ok: false, error: "I CFU devono essere un numero intero tra 1 e 60." };
  if (year !== null && (!Number.isInteger(year) || year < 1 || year > 10)) return { ok: false, error: "Anno non valido." };
  if (semester !== null && (!Number.isInteger(semester) || semester < 1 || semester > 3)) return { ok: false, error: "Semestre non valido." };
  if (!NEON_COLORS.includes(color)) return { ok: false, error: "Scegli un colore." };
  if (!(speed >= 0.5 && speed <= 3)) return { ok: false, error: "La velocità deve essere tra 0,5x e 3x." };
  if (!(coefficient >= 0.5 && coefficient <= 5)) return { ok: false, error: "Il coefficiente deve essere tra 0,5 e 5." };

  return { ok: true, value: { name, code, cfu, year, semester, kind, optional: bool(f, "optional"), color, speed, coefficient } };
}

function optionalDuration(raw: string): Result<number | null> {
  if (!raw) return { ok: true, value: null };
  const sec = parseDuration(raw);
  if (!sec || sec > 86400) return { ok: false, error: "Durata non valida (es. 1:32:10 o 45m)." };
  return { ok: true, value: sec };
}

export function parseLessonForm(f: FormData): Result<{ title: string; durationSec: number | null }> {
  const title = str(f, "title");
  if (!title || title.length > 300) return { ok: false, error: "Inserisci il titolo della lezione." };
  const d = optionalDuration(str(f, "duration"));
  if (!d.ok) return d;
  return { ok: true, value: { title, durationSec: d.value } };
}

/** Modifica di una lezione: durata (facoltativa) e minuto raggiunto (facoltativo, richiede la durata) */
/** Modifica di una lezione: titolo (se presente nel modulo), durata e minuto raggiunto */
export function parseLessonDetails(f: FormData): Result<{ title: string | null; durationSec: number | null; progressSec: number }> {
  const title = f.has("title") ? str(f, "title") : null;
  if (title !== null && (!title || title.length > 300)) return { ok: false, error: "Inserisci il titolo della lezione (max 300 caratteri)." };
  const d = optionalDuration(str(f, "duration"));
  if (!d.ok) return d;
  const rawProgress = str(f, "progress");
  if (!rawProgress) return { ok: true, value: { title, durationSec: d.value, progressSec: 0 } };
  if (d.value === null) return { ok: false, error: "Inserisci prima la durata della lezione." };
  const p = parseProgress(rawProgress, d.value);
  if (p === null) return { ok: false, error: "Minuto non valido (es. 40 o 0:40:00)." };
  return { ok: true, value: { title, durationSec: d.value, progressSec: p } };
}

export type SessionInput = {
  date: string;
  registrationDeadline: string | null;
  isTarget: boolean;
  location: string | null;
  startTime: string | null;
};

export function parseSessionForm(f: FormData): Result<SessionInput> {
  const date = str(f, "date");
  const registrationDeadline = str(f, "registrationDeadline") || null;
  const location = str(f, "location") || null;
  const startTime = str(f, "startTime") || null;
  if (!ISO_DATE.test(date)) return { ok: false, error: "Inserisci la data dell'appello." };
  if (location && location.length > 120) return { ok: false, error: "Aula troppo lunga (max 120 caratteri)." };
  if (startTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startTime)) return { ok: false, error: "Orario non valido (es. 09:30)." };
  if (registrationDeadline && !ISO_DATE.test(registrationDeadline)) return { ok: false, error: "Data di iscrizione non valida." };
  if (registrationDeadline && registrationDeadline > date)
    return { ok: false, error: "La scadenza di iscrizione deve essere prima dell'appello." };
  return { ok: true, value: { date, registrationDeadline, isTarget: bool(f, "isTarget"), location, startTime } };
}

/** Attività: il tempo è facoltativo (senza tempo resta fuori dal piano) */
export function parseTaskForm(f: FormData): Result<{ title: string; durationMin: number | null }> {
  const title = str(f, "title");
  if (!title || title.length > 300) return { ok: false, error: "Inserisci il nome dell'attività." };
  const raw = str(f, "duration");
  if (!raw) return { ok: true, value: { title, durationMin: null } };
  const sec = parseDuration(raw);
  if (!sec || sec > 6000 * 60) return { ok: false, error: "Tempo non valido (es. 3h o 90m), oppure lascialo vuoto." };
  return { ok: true, value: { title, durationMin: Math.max(1, Math.round(sec / 60)) } };
}

export type OutcomeInput =
  | { passed: true; grade: number | null; honors: boolean; date: string }
  | { passed: false; date: string };

/** Esito: per le idoneità il voto non c'è; per gli esami 18–30, lode solo con 30 */
export function parseOutcomeForm(f: FormData, kind: "esame" | "idoneita"): Result<OutcomeInput> {
  const date = str(f, "date");
  if (!ISO_DATE.test(date)) return { ok: false, error: "Inserisci la data." };
  if (str(f, "result") === "non_superato") return { ok: true, value: { passed: false, date } };
  if (kind === "idoneita") return { ok: true, value: { passed: true, grade: null, honors: false, date } };
  const grade = num(f, "grade");
  const honors = bool(f, "honors");
  if (!Number.isInteger(grade) || grade < 18 || grade > 30) return { ok: false, error: "Il voto deve essere tra 18 e 30." };
  if (honors && grade !== 30) return { ok: false, error: "La lode è possibile solo con 30." };
  return { ok: true, value: { passed: true, grade, honors, date } };
}

/** "0:40:00" o "40" (minuti) → secondi, limitato alla durata della lezione */
export function parseProgress(input: string, durationSec: number): number | null {
  const sec = parseDuration(input);
  if (sec === null) return input.trim() === "0" ? 0 : null;
  return Math.min(sec, durationSec);
}
