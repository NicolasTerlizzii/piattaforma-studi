/** Giorni della settimana: indice 0 = lunedì (come nel database) */
export const WEEKDAYS = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"] as const;
export const WEEKDAYS_SHORT = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"] as const;

export type OnboardingInput = {
  displayName: string;
  totalCfu: number;
  availability: number[]; // 7 valori in minuti
  defaultSpeed: number;
  defaultCoefficient: number;
  reviewDays: number;
  pomodoroWork: number;
  pomodoroShortBreak: number;
  pomodoroLongBreak: number;
  pomodoroLongEvery: number;
};

type Result = { ok: true; value: OnboardingInput } | { ok: false; error: string };

function num(v: FormDataEntryValue | null): number {
  if (v === null || v === "") return NaN;
  return Number(String(v).replace(",", "."));
}

function inRange(n: number, min: number, max: number) {
  return Number.isFinite(n) && n >= min && n <= max;
}

/** Valida i dati della configurazione iniziale (stessi limiti dei vincoli del database) */
export function parseOnboarding(form: FormData): Result {
  const displayName = String(form.get("displayName") ?? "").trim();
  const totalCfu = num(form.get("totalCfu"));
  const availability = Array.from({ length: 7 }, (_, i) => num(form.get(`availability_${i}`)));
  const defaultSpeed = num(form.get("defaultSpeed"));
  const defaultCoefficient = num(form.get("defaultCoefficient"));
  const reviewDays = num(form.get("reviewDays"));
  const pomodoroWork = num(form.get("pomodoroWork"));
  const pomodoroShortBreak = num(form.get("pomodoroShortBreak"));
  const pomodoroLongBreak = num(form.get("pomodoroLongBreak"));
  const pomodoroLongEvery = num(form.get("pomodoroLongEvery"));

  if (!displayName || displayName.length > 60) return { ok: false, error: "Inserisci un nome (max 60 caratteri)." };
  if (!Number.isInteger(totalCfu) || !inRange(totalCfu, 1, 600)) return { ok: false, error: "I CFU totali devono essere tra 1 e 600." };
  if (availability.some((m) => !Number.isInteger(m) || !inRange(m, 0, 1440)))
    return { ok: false, error: "La disponibilità di ogni giorno deve essere tra 0 e 24 ore." };
  if (availability.every((m) => m === 0)) return { ok: false, error: "Indica almeno un giorno in cui puoi studiare." };
  if (!inRange(defaultSpeed, 0.5, 3)) return { ok: false, error: "La velocità dei video deve essere tra 0,5x e 3x." };
  if (!inRange(defaultCoefficient, 0.5, 5)) return { ok: false, error: "Il coefficiente di studio deve essere tra 0,5 e 5." };
  if (!Number.isInteger(reviewDays) || !inRange(reviewDays, 0, 60)) return { ok: false, error: "I giorni di ripasso devono essere tra 0 e 60." };
  if (!Number.isInteger(pomodoroWork) || !inRange(pomodoroWork, 1, 180)) return { ok: false, error: "Il pomodoro deve durare tra 1 e 180 minuti." };
  if (!Number.isInteger(pomodoroShortBreak) || !inRange(pomodoroShortBreak, 1, 60)) return { ok: false, error: "La pausa breve deve durare tra 1 e 60 minuti." };
  if (!Number.isInteger(pomodoroLongBreak) || !inRange(pomodoroLongBreak, 1, 120)) return { ok: false, error: "La pausa lunga deve durare tra 1 e 120 minuti." };
  if (!Number.isInteger(pomodoroLongEvery) || !inRange(pomodoroLongEvery, 1, 12)) return { ok: false, error: "La pausa lunga deve arrivare ogni 1–12 pomodori." };

  return {
    ok: true,
    value: {
      displayName,
      totalCfu,
      availability,
      defaultSpeed,
      defaultCoefficient,
      reviewDays,
      pomodoroWork,
      pomodoroShortBreak,
      pomodoroLongBreak,
      pomodoroLongEvery,
    },
  };
}
