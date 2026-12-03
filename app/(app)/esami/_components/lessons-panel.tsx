"use client";

import { useActionState, useMemo, useRef, useState, useTransition, useEffect } from "react";
import { Check, ClipboardPaste, GripVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { dropIndex, moveItem } from "@/lib/core/reorder";
import { parseLessonList, watchedSec } from "@/lib/core/lessons";
import { formatClock, formatDuration } from "@/lib/core/time";
import { addLesson, addLessonsBulk, deleteLesson, reorderLessons, setLessonCompleted, setLessonDetails, type FormState } from "../actions";
import { FormMessage } from "./form-message";

export type LessonRowData = {
  id: string;
  title: string;
  duration_sec: number | null;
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

      {lessons.length > 0 && <SortableLessons examId={examId} lessons={lessons} />}
    </div>
  );
}

type Drag = { id: string; from: number; to: number; dy: number; startY: number; tops: number[]; heights: number[] };

/** Elenco delle lezioni riordinabile trascinando la maniglia (mouse e dito) o con le frecce da tastiera */
function SortableLessons({ examId, lessons }: { examId: string; lessons: LessonRowData[] }) {
  const [items, setItems] = useState(lessons);
  const [prev, setPrev] = useState(lessons);
  if (lessons !== prev) {
    setPrev(lessons);
    setItems(lessons);
  }
  const [drag, setDrag] = useState<Drag | null>(null);
  const [saving, start] = useTransition();
  const rows = useRef(new Map<string, HTMLLIElement>());

  function save(next: LessonRowData[]) {
    setItems(next);
    start(() => reorderLessons(examId, next.map((l) => l.id)));
  }

  function onPointerDown(e: React.PointerEvent, id: string, index: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const tops: number[] = [];
    const heights: number[] = [];
    for (const l of items) {
      const r = rows.current.get(l.id)?.getBoundingClientRect();
      tops.push((r?.top ?? 0) + window.scrollY);
      heights.push(r?.height ?? 0);
    }
    setDrag({ id, from: index, to: index, dy: 0, startY: e.clientY + window.scrollY, tops, heights });
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!drag) return;
    // scorrimento automatico vicino ai bordi dello schermo
    if (e.clientY < 90) window.scrollBy(0, -12);
    else if (e.clientY > window.innerHeight - 110) window.scrollBy(0, 12);
    const dy = e.clientY + window.scrollY - drag.startY;
    setDrag({ ...drag, dy, to: dropIndex(drag.tops, drag.heights, drag.from, dy) });
  }

  function onPointerUp() {
    if (!drag) return;
    const { from, to } = drag;
    setDrag(null);
    if (from !== to) save(moveItem(items, from, to));
  }

  function shift(i: number): number {
    if (!drag || i === drag.from) return 0;
    const h = drag.heights[drag.from];
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -h;
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return h;
    return 0;
  }

  return (
    <ol
      className={cn("divide-y divide-line rounded-[var(--radius-card)] border border-line", saving && "opacity-80")}
      aria-label="Lezioni (trascina la maniglia per riordinare)"
    >
      {items.map((l, i) => {
        const dragging = drag?.id === l.id;
        return (
          <LessonRow
            key={l.id}
            ref={(el) => {
              if (el) rows.current.set(l.id, el);
              else rows.current.delete(l.id);
            }}
            examId={examId}
            lesson={l}
            index={i + 1}
            dragging={dragging}
            style={
              drag
                ? { transform: `translateY(${dragging ? drag.dy : shift(i)}px)`, transition: dragging ? "none" : "transform 150ms" }
                : undefined
            }
            handle={
              <button
                type="button"
                aria-label={`Sposta "${l.title}" (posizione ${i + 1} di ${items.length}): trascina o usa le frecce`}
                onPointerDown={(e) => onPointerDown(e, l.id, i)}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  const to = e.key === "ArrowUp" ? i - 1 : e.key === "ArrowDown" ? i + 1 : null;
                  if (to === null || to < 0 || to >= items.length) return;
                  e.preventDefault();
                  save(moveItem(items, i, to));
                  requestAnimationFrame(() => rows.current.get(l.id)?.querySelector<HTMLButtonElement>("[data-handle]")?.focus());
                }}
                data-handle
                className="-ml-2 grid h-10 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:text-white active:cursor-grabbing"
              >
                <GripVertical className="size-4" />
              </button>
            }
          />
        );
      })}
    </ol>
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
          <Input name="duration" placeholder="Durata (facoltativa)" aria-label="Durata" />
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
  const total = preview.lessons.reduce((a, l) => a + (l.durationSec ?? 0), 0);
  const withoutDuration = preview.lessons.filter((l) => l.durationSec === null).length;

  return (
    <Card tone="outline" className="space-y-3">
      <p className="text-sm text-muted">
        Una lezione per riga. La durata in fondo alla riga è facoltativa: puoi aggiungerla dopo con la ✏️.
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
              Anteprima: {preview.lessons.length} lezioni
              {total > 0 && ` · ${formatDuration(total)}`}
              {withoutDuration > 0 && ` · ${withoutDuration} senza durata`}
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
                    <span className="shrink-0 tabular-nums text-muted">{l.durationSec ? formatClock(l.durationSec) : "—"}</span>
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

function LessonRow({
  examId,
  lesson,
  index,
  handle,
  dragging,
  style,
  ref,
}: {
  examId: string;
  lesson: LessonRowData;
  index: number;
  handle: React.ReactNode;
  dragging: boolean;
  style?: React.CSSProperties;
  ref: React.Ref<HTMLLIElement>;
}) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const done = Boolean(lesson.completed_at);
  const watched = watchedSec(lesson);
  const partial = !done && watched > 0 && lesson.duration_sec !== null;

  return (
    <li
      ref={ref}
      style={style}
      className={cn(
        "relative bg-black px-4 py-3 first:rounded-t-[var(--radius-card)] last:rounded-b-[var(--radius-card)]",
        pending && "opacity-60",
        dragging && "z-10 rounded-2xl bg-surface-2 shadow-2xl ring-2 ring-neon-yellow",
      )}
    >
      <div className="flex items-center gap-3">
        {handle}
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
            {lesson.duration_sec === null ? (
              "durata da inserire"
            ) : (
              <>
                {partial ? `${formatClock(watched)} / ` : ""}
                {formatClock(lesson.duration_sec)}
              </>
            )}
          </p>
          {partial && lesson.duration_sec !== null && (
            <div className="mt-1.5 h-1 w-full max-w-48 rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-neon-yellow" style={{ width: `${(watched / lesson.duration_sec) * 100}%` }} />
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          aria-label={`Modifica "${lesson.title}"`}
          aria-expanded={editing}
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-white"
        >
          {editing ? <X className="size-4" /> : <Pencil className="size-4" />}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            if (window.confirm(`Eliminare "${lesson.title}"?`)) start(() => deleteLesson(examId, lesson.id));
          }}
          aria-label={`Elimina "${lesson.title}"`}
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-neon-pink"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      {editing && <DetailsForm examId={examId} lesson={lesson} done={done} onDone={() => setEditing(false)} />}
    </li>
  );
}

function DetailsForm({ examId, lesson, done, onDone }: { examId: string; lesson: LessonRowData; done: boolean; onDone: () => void }) {
  const [state, action, pending] = useActionState(async (s: FormState, f: FormData) => {
    const r = await setLessonDetails(examId, lesson.id, s, f);
    if (r?.ok) onDone();
    return r;
  }, undefined);
  return (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-2 sm:pl-16">
      <label className="flex w-full flex-col gap-1 text-xs text-muted">
        Titolo
        <Input name="title" defaultValue={lesson.title} required maxLength={300} className="h-10 text-sm" autoFocus />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted">
        Durata
        <Input
          name="duration"
          defaultValue={lesson.duration_sec ? formatClock(lesson.duration_sec) : ""}
          placeholder="1:05:00"
          className="h-10 w-28"
        />
      </label>
      {!done && (
        <label className="flex flex-col gap-1 text-xs text-muted">
          Sono arrivato al minuto
          <Input
            name="progress"
            defaultValue={lesson.progress_sec ? formatClock(lesson.progress_sec) : ""}
            placeholder="40 o 0:40:00"
            className="h-10 w-32"
          />
        </label>
      )}
      <Button type="submit" disabled={pending} className="h-10 px-4">
        Salva
      </Button>
      <div className="w-full">
        <FormMessage state={state?.error ? state : undefined} />
      </div>
    </form>
  );
}
