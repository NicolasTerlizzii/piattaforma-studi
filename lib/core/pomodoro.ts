/**
 * Timer basato su timestamp: lo stato salva istanti (ms) e non un contatore,
 * così il tempo resta giusto dopo un refresh, con lo schermo bloccato o in un'altra scheda.
 */

export type TimerMode = "pomodoro" | "libero";
export type Phase = "work" | "short" | "long";
export type TimerConfig = { work: number; short: number; long: number; every: number }; // minuti

export type TimerState = {
  mode: TimerMode;
  phase: Phase;
  status: "idle" | "running" | "paused";
  /** fine della fase in corso (solo pomodoro in esecuzione) */
  phaseEndsAt: number | null;
  /** ms rimanenti della fase quando è ferma */
  remainingMs: number;
  /** inizio del tratto in esecuzione */
  runningSince: number | null;
  /** ms di studio accumulati prima del tratto in esecuzione */
  workMs: number;
  /** pomodori di studio completati */
  pomodoros: number;
  sessionStartedAt: number | null;
};

export type TimerEvent = { phaseEnded: Phase; next: Phase; at: number };

export const PHASE_LABEL: Record<Phase, string> = { work: "Studio", short: "Pausa breve", long: "Pausa lunga" };

export function phaseMs(phase: Phase, cfg: TimerConfig): number {
  return (phase === "work" ? cfg.work : phase === "short" ? cfg.short : cfg.long) * 60_000;
}

export function initialTimer(mode: TimerMode, cfg: TimerConfig): TimerState {
  return {
    mode,
    phase: "work",
    status: "idle",
    phaseEndsAt: null,
    remainingMs: mode === "pomodoro" ? phaseMs("work", cfg) : 0,
    runningSince: null,
    workMs: 0,
    pomodoros: 0,
    sessionStartedAt: null,
  };
}

const counts = (s: TimerState) => s.mode === "libero" || s.phase === "work";

export function startTimer(s: TimerState, now: number): TimerState {
  if (s.status === "running") return s;
  return {
    ...s,
    status: "running",
    runningSince: now,
    phaseEndsAt: s.mode === "pomodoro" ? now + s.remainingMs : null,
    sessionStartedAt: s.sessionStartedAt ?? now,
  };
}

export function pauseTimer(s: TimerState, now: number): TimerState {
  if (s.status !== "running" || s.runningSince === null) return s;
  return {
    ...s,
    status: "paused",
    workMs: s.workMs + (counts(s) ? now - s.runningSince : 0),
    remainingMs: s.phaseEndsAt !== null ? Math.max(0, s.phaseEndsAt - now) : s.remainingMs,
    runningSince: null,
    phaseEndsAt: null,
  };
}

/**
 * Fa avanzare il pomodoro fino a `now`, anche di più fasi se la pagina è rimasta chiusa.
 * Fine studio → parte da sola la pausa. Fine pausa → il nuovo pomodoro aspetta il clic.
 */
export function tickTimer(s: TimerState, cfg: TimerConfig, now: number): { state: TimerState; events: TimerEvent[] } {
  const events: TimerEvent[] = [];
  let st = s;
  while (st.mode === "pomodoro" && st.status === "running" && st.phaseEndsAt !== null && st.runningSince !== null && now >= st.phaseEndsAt) {
    const end = st.phaseEndsAt;
    if (st.phase === "work") {
      const pomodoros = st.pomodoros + 1;
      const next: Phase = pomodoros % cfg.every === 0 ? "long" : "short";
      events.push({ phaseEnded: "work", next, at: end });
      st = { ...st, workMs: st.workMs + (end - st.runningSince), pomodoros, phase: next, runningSince: end, phaseEndsAt: end + phaseMs(next, cfg) };
    } else {
      events.push({ phaseEnded: st.phase, next: "work", at: end });
      st = { ...st, phase: "work", status: "paused", runningSince: null, phaseEndsAt: null, remainingMs: phaseMs("work", cfg) };
    }
  }
  return { state: st, events };
}

/** Salta la fase: lo studio passa alla pausa breve (senza contare il pomodoro), la pausa torna allo studio */
export function skipPhase(s: TimerState, cfg: TimerConfig, now: number): TimerState {
  if (s.mode !== "pomodoro") return s;
  const worked = s.status === "running" && s.runningSince !== null && s.phase === "work" ? now - s.runningSince : 0;
  if (s.phase === "work") {
    return { ...s, workMs: s.workMs + worked, phase: "short", status: "running", runningSince: now, phaseEndsAt: now + phaseMs("short", cfg), sessionStartedAt: s.sessionStartedAt ?? now };
  }
  return { ...s, phase: "work", status: "paused", runningSince: null, phaseEndsAt: null, remainingMs: phaseMs("work", cfg) };
}

/** ms di studio effettivo fino a `now` (le pause non contano) */
export function workedMs(s: TimerState, now: number): number {
  return s.workMs + (s.status === "running" && s.runningSince !== null && counts(s) ? now - s.runningSince : 0);
}

/** Pomodoro: ms rimanenti della fase. Libero: ms trascorsi. */
export function displayMs(s: TimerState, now: number): number {
  if (s.mode === "libero") return workedMs(s, now);
  if (s.status === "running" && s.phaseEndsAt !== null) return Math.max(0, s.phaseEndsAt - now);
  return s.remainingMs;
}
