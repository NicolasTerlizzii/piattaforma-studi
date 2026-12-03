"use client";

import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
} from "react";
import { Check, Pencil, Trash2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { formatMinutes } from "@/lib/core/time";
import {
  addTask,
  deleteTask,
  setTaskCompleted,
  updateTask,
  type FormState,
} from "../actions";
import { FormMessage } from "./form-message";

export type TaskRowData = {
  id: string;
  title: string;
  duration_min: number | null;
  completed_at: string | null;
};

export function TasksPanel({
  examId,
  tasks,
}: {
  examId: string;
  tasks: TaskRowData[];
}) {
  const [state, action, pending] = useActionState(
    addTask.bind(null, examId),
    undefined,
  );
  const formRef = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) formRef.current?.reset();
  }, [state]);

  return (
    <div className="space-y-4">
      <Card tone="outline">
        <p className="mb-3 text-sm text-muted">
          Esercizi, letture, simulazioni d&apos;esame. Il tempo è facoltativo:
          se lo metti, il pianificatore distribuisce l&apos;attività insieme alle
          lezioni; senza tempo resta una voce da spuntare.
        </p>
        <form ref={formRef} action={action} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-[1fr_9rem]">
            <Input
              name="title"
              placeholder="Es. Esercizi capitolo 3"
              required
              aria-label="Attività"
            />
            <Input
              name="duration"
              placeholder="Tempo (facoltativo)"
              aria-label="Tempo (facoltativo)"
            />
          </div>
          <FormMessage state={state} />
          <Button type="submit" disabled={pending} className="h-10">
            Aggiungi attività
          </Button>
        </form>
      </Card>
      {tasks.length > 0 && (
        <ul className="divide-y divide-line overflow-hidden rounded-[var(--radius-card)] border border-line">
          {tasks.map((t) => (
            <TaskRow key={t.id} examId={examId} task={t} />
          ))}
        </ul>
      )}
    </div>
  );
}

function TaskRow({ examId, task }: { examId: string; task: TaskRowData }) {
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState(false);
  const done = Boolean(task.completed_at);
  return (
    <li className={cn("px-4 py-3", pending && "opacity-60")}>
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="checkbox"
          aria-checked={done}
          aria-label={`Segna "${task.title}" come ${done ? "da fare" : "fatta"}`}
          disabled={pending}
          onClick={() => start(() => setTaskCompleted(examId, task.id, !done))}
          className={cn(
            "grid size-8 shrink-0 place-items-center rounded-full border-2",
            done
              ? "border-neon-green bg-neon-green text-black"
              : "border-line hover:border-white",
          )}
        >
          {done && <Check className="size-4" strokeWidth={3} />}
        </button>
        <div className="min-w-0 flex-1">
          <p
            className={cn(
              "truncate text-sm font-semibold",
              done && "text-muted line-through",
            )}
          >
            {task.title}
          </p>
          <p className="text-xs text-muted">
            {task.duration_min
              ? formatMinutes(task.duration_min)
              : "senza tempo · fuori dal piano"}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing((v) => !v)}
          aria-label={`Modifica "${task.title}"`}
          aria-expanded={editing}
          className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-white"
        >
          {editing ? <X className="size-4" /> : <Pencil className="size-4" />}
        </button>
        <button
          type="button"
          disabled={pending}
          aria-label={`Elimina "${task.title}"`}
          onClick={() => {
            if (window.confirm(`Eliminare "${task.title}"?`))
              start(() => deleteTask(examId, task.id));
          }}
          className="grid size-9 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-neon-pink"
        >
          <Trash2 className="size-4" />
        </button>
      </div>
      {editing && (
        <TaskEditForm
          examId={examId}
          task={task}
          onDone={() => setEditing(false)}
        />
      )}
    </li>
  );
}

function TaskEditForm({
  examId,
  task,
  onDone,
}: {
  examId: string;
  task: TaskRowData;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(
    async (s: FormState, f: FormData) => {
      const r = await updateTask(examId, task.id, s, f);
      if (r?.ok) onDone();
      return r;
    },
    undefined,
  );
  return (
    <form
      action={action}
      className="mt-3 grid gap-2 sm:grid-cols-[1fr_7rem_auto] sm:pl-11"
    >
      <Input
        name="title"
        defaultValue={task.title}
        required
        maxLength={300}
        aria-label="Attività"
        className="h-10 text-sm"
        autoFocus
      />
      <Input
        name="duration"
        defaultValue={task.duration_min ? formatMinutes(task.duration_min) : ""}
        placeholder="Tempo"
        aria-label="Tempo (facoltativo)"
        className="h-10 text-sm"
      />
      <Button type="submit" disabled={pending} className="h-10 px-4">
        Salva
      </Button>
      {state?.error && (
        <p className="text-xs text-neon-pink sm:col-span-3">{state.error}</p>
      )}
    </form>
  );
}
