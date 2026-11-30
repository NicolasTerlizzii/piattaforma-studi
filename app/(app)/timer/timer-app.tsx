"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Pause, Play, SkipForward, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FormError, inputClass } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { isNeonColor } from "@/lib/colors";
import { beep, askNotificationPermission, notify } from "@/lib/client-notify";
import {
  PHASE_LABEL,
  displayMs,
  initialTimer,
  pauseTimer,
  phaseMs,
  skipPhase,
  startTimer,
  tickTimer,
  workedMs,
  type TimerConfig,
  type TimerMode,
  type TimerState,
} from "@/lib/core/pomodoro";
import { formatClock, parseDuration } from "@/lib/core/time";
import { saveStudySession } from "./actions";

export type TimerExam = {
  id: string;
  name: string;
  color: string;
  lessons: { id: string; title: string; durationSec: number | null; progressSec: number }[];
};

type Saved = { state: TimerState; examId: string | null; lessonId: string | null; planItemId: string | null };
const KEY = "piattaforma-studi:timer";

function load(): Saved | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Saved) : null;
  } catch {
    return null;
  }
}

export function TimerApp({
  config,
  exams,
  initial,
}: {
  config: TimerConfig;
  exams: TimerExam[];
  initial: { examId: string | null; lessonId: string | null; planItemId: string | null };
}) {
  const router = useRouter();
  const [state, setState] = useState<TimerState>(() => initialTimer("pomodoro", config));
  const [examId, setExamId] = useState<string | null>(null);
  const [lessonId, setLessonId] = useState<string | null>(null);
  const [planItemId, setPlanItemId] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [loaded, setLoaded] = useState(false);
  const [finishing, setFinishing] = useState<{ endedAt: number; workSec: number } | null>(null);
  const [reached, setReached] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  // Ripristino dopo refresh; i parametri dell'URL (dal piano) vincono se il timer è fermo
  useEffect(() => {
    const saved = load();
    const fromUrl = initial.examId || initial.lessonId;
    /* eslint-disable react-hooks/set-state-in-effect -- lettura una tantum di localStorage dopo l'idratazione */
    if (saved && (saved.state.status !== "idle" || !fromUrl)) {
      setState(saved.state);
      setExamId(saved.examId);
      setLessonId(saved.lessonId);
      setPlanItemId(saved.planItemId);
    } else if (fromUrl) {
      const exam = exams.find((e) => e.id === initial.examId || e.lessons.some((l) => l.id === initial.lessonId));
      setExamId(exam?.id ?? null);
      setLessonId(exam?.lessons.some((l) => l.id === initial.lessonId) ? initial.lessonId : null);
      setPlanItemId(initial.planItemId);
    }
    setLoaded(true);
    /* eslint-enable react-hooks/set-state-in-effect */
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(KEY, JSON.stringify({ state, examId, lessonId, planItemId } satisfies Saved));
    } catch {
      /* spazio esaurito o navigazione privata */
    }
  }, [loaded, state, examId, lessonId, planItemId]);

  // Orologio: ricalcola dai timestamp a ogni tick e quando si torna sulla pagina
  useEffect(() => {
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const { state: next, events } = tickTimer(stateRef.current, config, t);
      if (events.length) {
        stateRef.current = next;
        setState(next);
        const last = events[events.length - 1];
        beep();
        void notify(
          last.phaseEnded === "work" ? "Pomodoro completato 🍅" : "Pausa finita",
          last.phaseEnded === "work" ? `Ora ${PHASE_LABEL[last.next].toLowerCase()}.` : "Quando vuoi, riparti con lo studio.",
        );
      }
    };
    tick();
    const id = setInterval(tick, 500);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [config]);

  const exam = exams.find((e) => e.id === examId) ?? null;
  const lesson = exam?.lessons.find((l) => l.id === lessonId) ?? null;
  const shown = displayMs(state, now);
  const total = state.mode === "pomodoro" ? phaseMs(state.phase, config) : 0;
  const ratio = state.mode === "pomodoro" && total ? 1 - shown / total : 0;
  const running = state.status === "running";
  const isBreak = state.mode === "pomodoro" && state.phase !== "work";
  const locked = state.status !== "idle";

  useEffect(() => {
    document.title = running ? `${formatClock(shown / 1000)} · ${state.mode === "pomodoro" ? PHASE_LABEL[state.phase] : "Studio"}` : "Timer · Piattaforma Studi";
  }, [running, shown, state.mode, state.phase]);

  const tone = useMemo(() => (isBreak ? "green" : exam && isNeonColor(exam.color) ? exam.color : "blue"), [isBreak, exam]);

  function setMode(mode: TimerMode) {
    if (locked) return;
    setState(initialTimer(mode, config));
  }

  function onStart() {
    void askNotificationPermission();
    setState((s) => startTimer(s, Date.now()));
  }

  function onStop() {
    const t = Date.now();
    const paused = pauseTimer(state, t);
    setState(paused);
    setFinishing({ endedAt: t, workSec: Math.round(workedMs(paused, t) / 1000) });
    setReached(lesson?.durationSec ? formatClock(Math.min(lesson.durationSec, lesson.progressSec + workedMs(paused, t) / 1000)) : "");
  }

  function save(lessonResult: "completed" | "progress" | null) {
    if (!finishing) return;
    setError(null);
    let lessonPayload: { type: "completed" } | { type: "progress"; sec: number } | null = null;
    if (lessonResult === "completed") lessonPayload = { type: "completed" };
    if (lessonResult === "progress") {
      const sec = parseDuration(reached);
      if (!sec) return setError("Scrivi il minuto raggiunto, per esempio 42:30 o 1:05:00.");
      lessonPayload = { type: "progress", sec };
    }
    startTransition(async () => {
      const res = await saveStudySession({
        mode: state.mode,
        examId,
        lessonId,
        planItemId,
        startedAt: state.sessionStartedAt ?? finishing.endedAt,
        endedAt: finishing.endedAt,
        durationSec: finishing.workSec,
        pomodoros: state.pomodoros,
        lesson: lessonPayload,
      });
      if (res.error) return setError(res.error);
      setFinishing(null);
      setState(initialTimer(state.mode, config));
      setPlanItemId(null);
      if (lessonResult === "completed") setLessonId(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        <Chip active={state.mode === "pomodoro"} onClick={() => setMode("pomodoro")} disabled={locked}>
          Pomodoro {config.work}/{config.short}
        </Chip>
        <Chip active={state.mode === "libero"} onClick={() => setMode("libero")} disabled={locked}>
          Cronometro libero
        </Chip>
      </div>

      <Card tone={tone} className="relative overflow-hidden transition-colors">
        <div className="flex items-center justify-between text-sm font-bold">
          <span>{state.mode === "pomodoro" ? PHASE_LABEL[state.phase] : "Studio libero"}</span>
          {state.mode === "pomodoro" && (
            <span aria-label={`${state.pomodoros} pomodori completati`}>
              {Array.from({ length: config.every }).map((_, i) => (
                <span key={i} className={cn("ml-1 inline-block size-2.5 rounded-full", i < state.pomodoros % config.every || (state.pomodoros > 0 && state.pomodoros % config.every === 0 && state.phase === "long") ? "bg-black" : "bg-black/20")} />
              ))}
            </span>
          )}
        </div>
        <p className="my-8 text-center text-7xl font-extrabold tabular-nums tracking-tight sm:text-8xl" aria-live="off" suppressHydrationWarning>
          {formatClock(shown / 1000)}
        </p>
        {state.mode === "pomodoro" && (
          <div className="mb-6 h-2 rounded-full bg-black/15">
            <div className="h-full rounded-full bg-black transition-[width] duration-500" style={{ width: `${Math.round(ratio * 100)}%` }} />
          </div>
        )}
        <div className="flex items-center justify-center gap-3">
          {running ? (
            <Button variant="dark" onClick={() => setState((s) => pauseTimer(s, Date.now()))} className="h-14 px-8">
              <Pause className="size-5 fill-current" /> Pausa
            </Button>
          ) : (
            <Button variant="dark" onClick={onStart} className="h-14 px-8" disabled={!!finishing}>
              <Play className="size-5 fill-current" /> {state.status === "idle" ? "Avvia" : "Riprendi"}
            </Button>
          )}
          {state.mode === "pomodoro" && locked && (
            <button type="button" onClick={() => setState((s) => skipPhase(s, config, Date.now()))} aria-label="Salta fase" className="grid size-14 place-items-center rounded-full bg-black/10 hover:bg-black/20">
              <SkipForward className="size-5" />
            </button>
          )}
          {locked && (
            <button type="button" onClick={onStop} aria-label="Termina sessione" className="grid size-14 place-items-center rounded-full bg-black/10 hover:bg-black/20" disabled={!!finishing}>
              <Square className="size-5 fill-current" />
            </button>
          )}
        </div>
        <p className="mt-4 text-center text-xs font-semibold opacity-70">
          Studio effettivo: {formatClock(workedMs(state, now) / 1000)}
        </p>
      </Card>

      {finishing ? (
        <Card tone="outline" className="space-y-4">
          <div>
            <p className="text-lg font-bold">Sessione finita: {formatClock(finishing.workSec)} di studio</p>
            {lesson && <p className="text-sm text-muted">{lesson.title}</p>}
          </div>
          {lesson ? (
            <>
              <Button onClick={() => save("completed")} disabled={pending} className="w-full">
                <Check className="size-4" /> Lezione finita
              </Button>
              {lesson.durationSec ? (
                <div className="flex gap-2">
                  <input
                    value={reached}
                    onChange={(e) => setReached(e.target.value)}
                    className={cn(inputClass, "flex-1")}
                    aria-label="Minuto raggiunto"
                    placeholder="Minuto raggiunto, es. 42:30"
                  />
                  <Button variant="outline" onClick={() => save("progress")} disabled={pending}>
                    Salva minuto
                  </Button>
                </div>
              ) : (
                <p className="text-xs text-muted">Questa lezione non ha ancora una durata: per salvare il minuto raggiunto aggiungila dalla pagina dell&apos;esame.</p>
              )}
            </>
          ) : null}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => save(null)} disabled={pending} className="flex-1">
              {pending ? "Salvo…" : "Salva solo il tempo"}
            </Button>
            <Button variant="ghost" onClick={() => setFinishing(null)} disabled={pending}>
              Continua
            </Button>
          </div>
          <FormError message={error} />
        </Card>
      ) : (
        <Card tone="outline" className="space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Esame</span>
            <select
              className={inputClass}
              value={examId ?? ""}
              disabled={locked}
              onChange={(e) => {
                setExamId(e.target.value || null);
                setLessonId(null);
                setPlanItemId(null);
              }}
            >
              <option value="">Nessuno (studio libero)</option>
              {exams.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          {exam && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold">Lezione</span>
              <select
                className={inputClass}
                value={lessonId ?? ""}
                disabled={locked}
                onChange={(e) => {
                  setLessonId(e.target.value || null);
                  setPlanItemId(null);
                }}
              >
                <option value="">Nessuna lezione in particolare</option>
                {exam.lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                    {l.progressSec > 0 && l.durationSec ? ` (da ${formatClock(l.progressSec)})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}
          {locked && <p className="text-xs text-muted">Esame e lezione si cambiano a timer terminato.</p>}
        </Card>
      )}
    </div>
  );
}
