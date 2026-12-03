"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { MoreHorizontal } from "lucide-react";
import { recordOutcome, setExamStatus } from "@/app/(app)/esami/actions";
import { Button } from "@/components/ui/button";
import { Field, Input, inputClass } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { EXAM_STATUSES, STATUS_LABEL, type ExamStatus } from "@/lib/core/exam-status";

export type StatusExam = { id: string; name: string; status: ExamStatus; kind: "esame" | "idoneita" };

/**
 * Cambio di stato condiviso da Kanban, Lista e pagina dell'esame.
 * "Sostenuto" apre il dialogo del voto; uscire da "Sostenuto" chiede conferma (il voto si cancella).
 */
export function useStatusChange(onOptimistic?: (id: string, status: ExamStatus) => void) {
  const [pending, start] = useTransition();
  const [passing, setPassing] = useState<StatusExam | null>(null);

  function change(exam: StatusExam, status: ExamStatus) {
    if (status === exam.status) return;
    if (status === "sostenuto") {
      setPassing(exam);
      return;
    }
    if (exam.status === "sostenuto" && !window.confirm(`Spostare ${exam.name} in "${STATUS_LABEL[status]}"? Il voto registrato verrà cancellato.`)) return;
    start(async () => {
      onOptimistic?.(exam.id, status);
      const r = await setExamStatus(exam.id, status);
      if (r?.error) window.alert(r.error);
    });
  }

  const dialog = passing ? <PassDialog key={passing.id} exam={passing} onClose={() => setPassing(null)} /> : null;
  return { change, pending, dialog };
}

/** Menu nativo degli stati (comodo anche sul telefono) */
export function StatusSelect({
  exam,
  onChange,
  variant = "field",
  className,
  onMoveUp,
  onMoveDown,
}: {
  exam: StatusExam;
  onChange: (status: ExamStatus) => void;
  variant?: "field" | "icon";
  className?: string;
  /** voci extra "Sposta su/giù" (riordino dentro la colonna del Kanban) */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
}) {
  const select = (
    <select
      value={exam.status}
      onChange={(e) => {
        if (e.target.value === "__su") return onMoveUp?.();
        if (e.target.value === "__giu") return onMoveDown?.();
        onChange(e.target.value as ExamStatus);
      }}
      aria-label={variant === "icon" ? `Sposta ${exam.name} in…` : `Stato di ${exam.name}`}
      className={
        variant === "icon"
          ? "absolute inset-0 cursor-pointer appearance-none opacity-0"
          : cn("h-9 cursor-pointer rounded-full border border-line bg-black pl-3 pr-7 text-xs font-bold text-white", className)
      }
    >
      {variant === "icon" && (
        <option value={exam.status} disabled>
          Sposta in…
        </option>
      )}
      {EXAM_STATUSES.map((s) => (
        <option key={s} value={s} disabled={variant === "icon" && s === exam.status}>
          {STATUS_LABEL[s]}
        </option>
      ))}
      {(onMoveUp || onMoveDown) && (
        <optgroup label="Ordine nella colonna">
          {onMoveUp && <option value="__su">↑ Sposta su</option>}
          {onMoveDown && <option value="__giu">↓ Sposta giù</option>}
        </optgroup>
      )}
    </select>
  );
  if (variant === "field") return select;
  return (
    <span className={cn("relative grid size-8 shrink-0 place-items-center rounded-full hover:bg-black/10", className)}>
      <MoreHorizontal className="size-4" aria-hidden />
      {select}
    </span>
  );
}

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Dialogo del voto quando un esame passa a "Sostenuto" */
function PassDialog({ exam, onClose }: { exam: StatusExam; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [state, action, pending] = useActionState(recordOutcome.bind(null, exam.id, exam.kind), undefined);
  const [grade, setGrade] = useState(27);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    if (state?.ok) onClose();
  }, [state, onClose]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby={`esito-${exam.id}`}
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-[var(--radius-card)] border border-line bg-surface p-5 text-ink backdrop:bg-black/70"
    >
      <form action={action} className="space-y-4">
        <h2 id={`esito-${exam.id}`} className="text-lg font-extrabold leading-tight">
          {exam.name}: {exam.kind === "idoneita" ? "idoneità conseguita" : "com'è andata?"}
        </h2>
        <input type="hidden" name="result" value="superato" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Data">
            <Input name="date" type="date" defaultValue={todayIso()} required className="h-11 px-3 text-sm" />
          </Field>
          {exam.kind === "esame" && (
            <Field label="Voto">
              <select name="grade" value={grade} onChange={(e) => setGrade(Number(e.target.value))} className={cn(inputClass, "h-11")}>
                {Array.from({ length: 13 }, (_, i) => 30 - i).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {exam.kind === "esame" && grade === 30 && (
          <label className="flex items-center gap-3 text-sm font-semibold">
            <input type="checkbox" name="honors" className="size-5 accent-neon-green" /> Con lode
          </label>
        )}
        {state?.error && <p className="text-sm text-neon-pink">{state.error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={pending} className="h-11 flex-1">
            {pending ? "Salvo…" : "Segna come sostenuto"}
          </Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => ref.current?.close()}>
            Annulla
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** Stato nella pagina dell'esame */
export function ExamStatusPicker({ exam }: { exam: StatusExam }) {
  const { change, pending, dialog } = useStatusChange();
  return (
    <div className={cn("flex items-center gap-2 text-sm font-semibold", pending && "opacity-60")}>
      Stato
      <StatusSelect exam={exam} onChange={(s) => change(exam, s)} />
      {dialog}
    </div>
  );
}
