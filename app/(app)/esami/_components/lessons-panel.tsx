"use client";

import { useActionState, useMemo, useRef, useState, useTransition, useEffect } from "react";
import { Check, ClipboardPaste, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { parseLessonList, watchedSec } from "@/lib/core/lessons";
import { formatClock, formatDuration } from "@/lib/core/time";
import { addLesson, addLessonsBulk, deleteLesson, setLessonCompleted, setLessonProgress, type FormState } from "../actions";
import { FormMessage } from "./form-message";

export type LessonRowData = {
  id: string;
  title: string;
  duration_sec: number;
  progress_sec: number;
  completed_at: string | null;
};

export function LessonsPanel({ examId, lessons }: { examId: string; lessons: LessonRowData[] }) {
  const [mode, setMode] = useState<"none" | "one" | "bulk">(lessons.length ? "none" : "bulk");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button variant={mode === "one" ? "primary" : "outline"} className="h-10" onClick={() => setMode(mode === "one" ? "none" : "one")}>
          <Plus className="size-4" /> Una lezione
        </Button>
        <Button variant={mode === "bulk" ? "primary" : "outline"} className="h-10" onClick={() => setMode(mode === "bulk" ? "none" : "bulk")}>
          <ClipboardPaste className="size-4" /> Incolla elenco
        </Button>
      </div>
      {mode === "one" && <AddLessonForm examId={examId} />}
      {mode === "bulk" && <BulkLessonForm examId={examId} onDone={() => setMode("none")} />}

      {lessons.length > 0 && (
        <ol className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line">
          {lessons.map((l, i) => (
            <LessonRow key={l.id} examId={examId} lesson={l} index={i + 1} />
          ))}
        </ol>
      )}
    </div>
  );
}

function AddLessonForm({ examId }: { examId: string }) {
  const [state, action, pending] = useActionState(addLesson.bind(null, examId), undefined);
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);
  return (
    <Card tone="outline">
      <form ref={formRef} action={action} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
          <Input name="title" placeholder="Titolo della lezione" required aria-label="Titolo" />
          <Input name="duration" placeholder="1:32:10" required aria-label="Durata" />
        </div>
        <FormMessage state={state} />
        <Button type="submit" disabled={pending} className="h-10">
          Aggiungi
        </Button>
      </form>
    </Card>
  );
}

function BulkLessonForm({ examId, onDone }: { examId: string; onDone: () => void }) {
  const [text, setText] = useState("");
  const [state, action, pending] = useActionState(async (s: FormState, f: FormData) => {
    const r = await addLessonsBulk(examId, s, f);
    if (r?.ok) {
      setText("");
      onDone();
    }
    return r;
  }, undefined);
  const preview = useMemo(() => parseLessonList(text), [text]);
  const total = preview.lessons.reduce((a, l) => a + l.durationSec, 0);

  return (
    <Card tone="outline" className="space-y-3">
      <p className="text-sm text-muted">
        Una lezione per riga, con la durata in fondo. Va bene copiare l&apos;elenco dalla piattaforma dell&apos;università.
      </p>
      <form action={action} className="space-y-3">
        <textarea
          name="list"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={6}
          placeholder={"Lezione 1 - Introduzione 1:32:10\nLezione 2 - Il bilancio 1:18:45\nLezione 3 - Lo stato patrimoniale 58:20"}
          className="w-full rounded-2xl border border-line bg-surface p-4 font-mono text-sm text-ink placeholder:text-muted focus:border-white focus:outline-none"
          aria-label="Elenco lezioni"
        />
        {text.trim() && (
          <div className="space-y-2 text-sm">
            <p className="font-semibold">
              Anteprima: {preview.lessons.length} lezioni · {formatDuration(total)}
            </p>
            {preview.errors.length > 0 && (
              <ul className="space-y-1 rounded-2xl bg-neon-pink/15 p-3 text-xs text-neon-pink">
                {preview.errors.slice(0, 5).map((e) => (
                  <li key={e.line}>
                    Riga {e.line}: {e.reason} — “{e.text.slice(0, 50)}”
                  </li>
                ))}
              </ul>
            )}
            {preview.lessons.length > 0 && (
              <ul className="max-h-48 space-y-1 overflow-y-auto rounded-2xl bg-surface-2 p-3 text-xs">
                {preview.lessons.map((l, i) => (
                  <li key={i} className="flex justify-between gap-3">
                    <span className="truncate">{l.title}</span>
                    <span className="shrink-0 tabular-nums text-muted">{formatClock(l.durationSec)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <FormMessage state={state} />
        <Button type="submit" disabled={pending || !preview.lessons.length || preview.errors.length > 0} className="h-10">
          {pending ? "Aggiungo…" : `Aggiungi ${preview.lessons.length || ""} lezioni`}
        </Button>
      </form>
    </Card>
  );
}

function LessonRow({ examId, lesson, index }: { examId: string; lesson: LessonRowData; index: number }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const done = Boolean(lesson.completed_at);
  const watched = watchedSec(lesson);
  const partial = !done && watched > 0;

  return (
    <li className={cn("bg-black px-4 py-3", pending && "opacity-60")}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={done ? `Segna "${lesson.title}" come da vedere` : `Segna "${lesson.title}" come vista`}
          disabled={pending}
          onClick={() => start(() => setLessonCompleted(examId, lesson.id, !done))}
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-full border-2 transition-colors",
            done ? "border-neon-green bg-neon-green text-black" : "border-line hover:border-white",
          )}
        >
          {done ? <Check className="size-4" strokeWidth={3} /> : <span className="text-[11px] font-bold text-muted">{index}</span>}
        </button>
        <div className="min-w-0 flex-1">
          <p className={cn("truncate text-sm font-semibold", done && "text-muted line-through")}>{lesson.title}</p>
          <p className="text-xs text-muted tabular-nums">
            {partial ? `${formatClock(watched)} / ` : ""}
            {formatClock(lesson.duration_sec)}
          </p>
          {partial && (
            <div className="mt-1.5 h-1 w-full max-w-48 rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-neon-yellow" style={{ width: `${(watched / lesson.duration_sec) * 100}%` }} />
            </div>
          )}
        </div>
        {!done && (
          <button
            type="button"
            onClick={() => setEditing((v) => !v)}
            aria-label={`Segna il minuto raggiunto in "${lesson.title}"`}
            className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-white"
          >
            {editing ? <X className="size-4" /> : <Pencil className="size-4" />}
          </button>
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (window.confirm(`Eliminare "${lesson.title}"?`)) start(() => deleteLesson(examId, lesson.id));
          }}
          aria-label={`Elimina "${lesson.title}"`}
          className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-neon-pink"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      {editing && <ProgressForm examId={examId} lesson={lesson} onDone={() => setEditing(false)} />}
    </li>
  );
}

function ProgressForm({ examId, lesson, onDone }: { examId: string; lesson: LessonRowData; onDone: () => void }) {
  const [state, action, pending] = useActionState(async (s: FormState, f: FormData) => {
    const r = await setLessonProgress(examId, lesson.id, s, f);
    if (r?.ok) onDone();
    return r;
  }, undefined);
  return (
    <form action={action} className="mt-3 flex flex-wrap items-center gap-2 pl-11">
      <label className="text-xs text-muted" htmlFor={`p-${lesson.id}`}>
        Sono arrivato al minuto
      </label>
      <Input
        id={`p-${lesson.id}`}
        name="progress"
        defaultValue={lesson.progress_sec ? formatClock(lesson.progress_sec) : ""}
        placeholder="40 o 0:40:00"
        className="h-10 w-32"
        autoFocus
      />
      <Button type="submit" disabled={pending} className="h-10 px-4">
        Salva
      </Button>
      <div className="w-full">
        <FormMessage state={state?.error ? state : undefined} />
      </div>
    </form>
  );
}
