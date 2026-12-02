"use client";

import { useActionState, useState, useTransition } from "react";
import { RefreshCw, Settings2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, inputClass } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { isNeonColor } from "@/lib/colors";
import { daysBetween, formatShortDate } from "@/lib/core/dates";
import { formatMinutes } from "@/lib/core/time";
import type { PlanInfo } from "@/lib/plans";
import { FormMessage } from "../esami/_components/form-message";
import { addPlan, recalculate, removePlan, updatePlan } from "./actions";
import { PacePicker, paceLabel } from "./pace-picker";

export function AddPlanForm({ exams, onNeon }: { exams: { id: string; name: string }[]; onNeon?: boolean }) {
  const [state, action, pending] = useActionState(addPlan, undefined);
  if (!exams.length) return <p className="text-sm">Tutti gli esami da sostenere sono già nel piano.</p>;
  return (
    <form action={action} className="space-y-3">
      <select name="exam_id" className={cn(inputClass, "bg-black text-white")} aria-label="Esame da pianificare" required defaultValue="">
        <option value="" disabled>
          Scegli un esame…
        </option>
        {exams.map((e) => (
          <option key={e.id} value={e.id}>
            {e.name}
          </option>
        ))}
      </select>
      <PacePicker onNeon={onNeon} />
      <FormMessage state={state} />
      <Button type="submit" disabled={pending} className="h-10">
        {pending ? "Calcolo…" : "Aggiungi al piano"}
      </Button>
    </form>
  );
}

export function RecalculateButton() {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      onClick={() => start(() => recalculate())}
      disabled={pending}
      className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold hover:bg-surface-2"
    >
      <RefreshCw className={cn("size-3.5", pending && "animate-spin")} /> Ricalcola
    </button>
  );
}

type Session = { id: string; date: string; location: string | null; start_time: string | null };

export function PlanCard({ plan, sessions }: { plan: PlanInfo; sessions: Session[] }) {
  const [editing, setEditing] = useState(false);
  const [state, action, pending] = useActionState(updatePlan.bind(null, plan.planId), undefined);
  const [removing, startRemove] = useTransition();
  const f = plan.feasibility;
  const late = f && f.missingMin > 0;
  const tone = isNeonColor(plan.color) ? plan.color : "yellow";
  const pace = paceLabel(plan.pace);
  const [paceMode, setPaceMode] = useState(plan.pace.mode);
  const unitLabel = (n: number) => (plan.pace.mode === "lezioni" ? (n === 1 ? "1 lezione" : `${n} lezioni`) : formatMinutes(n));

  return (
    <Card tone={late ? "outline" : tone} className={cn("space-y-3", late && "border-neon-pink")}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold leading-tight">{plan.examName}</p>
          <p className={cn("text-xs", late ? "text-muted" : "opacity-70")}>
            {plan.examDate ? (
              <>
                Appello {formatShortDate(plan.examDate)}
                {plan.sessionLocation ? ` · ${plan.sessionLocation}` : ""}
                {plan.sessionTime ? ` · ${plan.sessionTime}` : ""}
              </>
            ) : (
              "Nessun appello futuro: aggiungine uno dalla pagina dell'esame"
            )}
          </p>
        </div>
        <button type="button" onClick={() => setEditing((e) => !e)} aria-label="Impostazioni del piano" aria-expanded={editing} className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-black/10">
          <Settings2 className="size-4" />
        </button>
      </div>

      {f && (
        <div className="text-sm">
          <p className="font-semibold">
            {formatMinutes(f.scheduledMin)} pianificati su {formatMinutes(f.requiredMin)}
          </p>
          {pace && (
            <p className="font-semibold">
              {pace}
              {f.finishDate && !late ? ` · finisci ${conArticolo(formatShortDate(f.finishDate))}` : ""}
            </p>
          )}
          <p className={cn("text-xs", late ? "text-muted" : "opacity-70")}>
            Nuove lezioni fino al {formatShortDate(f.lastStudyDay)}, poi {plan.reviewDays} giorni di ripasso
            {plan.sharePct && !pace ? ` · quota ${plan.sharePct}%` : ""}
          </p>
          {f.estimatedLessons > 0 && <p className={cn("mt-1 text-xs", late ? "text-muted" : "opacity-70")}>{f.estimatedLessons} lezioni con durata stimata</p>}
        </div>
      )}

      {late && f && (
        <div className="space-y-1.5 rounded-2xl bg-neon-pink p-3 text-sm text-black">
          <p className="font-bold">Non ci stai dentro: mancano {formatMinutes(f.missingMin)}</p>
          <ul className="list-disc space-y-0.5 pl-4 text-xs">
            {plan.pace.mode === "auto" ? (
              <li>studia {formatMinutes(f.extraPerDay ?? 0)} in più nei giorni disponibili (Impostazioni → disponibilità)</li>
            ) : (
              <li>passa a {unitLabel(f.neededPerDay ?? 0)} al giorno (⚙️ qui sopra)</li>
            )}
            {plan.nextDate && plan.examDate && (
              <li>
                punta all&apos;appello del {formatShortDate(plan.nextDate)} ({daysBetween(plan.examDate, plan.nextDate)} giorni dopo)
              </li>
            )}
            {plan.reviewDays > 0 && <li>riduci i giorni di ripasso finale</li>}
          </ul>
        </div>
      )}

      {editing && (
        <form action={action} className={cn("space-y-3 rounded-2xl p-3", late ? "bg-surface-2" : "bg-black/10")}>
          <Field label="Appello obiettivo">
            <select name="target_session_id" defaultValue={sessions.find((s) => s.date === plan.examDate)?.id ?? ""} className={cn(inputClass, "h-10 bg-black text-sm text-white")}>
              <option value="">Il prossimo disponibile</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatShortDate(s.date)}
                  {s.location ? ` · ${s.location}` : ""}
                </option>
              ))}
            </select>
          </Field>
          <PacePicker initial={plan.pace} onNeon={!late} onModeChange={setPaceMode} />
          <div className="grid grid-cols-2 gap-2">
            <Field label="Giorni di ripasso">
              <input name="review_days" type="number" min={0} max={60} defaultValue={plan.reviewDays} className={cn(inputClass, "h-10 bg-black text-white")} />
            </Field>
            {paceMode === "auto" && (
              <Field label="Quota giornata %">
                <input name="share_pct" type="number" min={1} max={100} placeholder="auto" defaultValue={plan.sharePct ?? ""} className={cn(inputClass, "h-10 bg-black text-white")} />
              </Field>
            )}
          </div>
          {paceMode === "auto" && <p className={cn("text-xs", late ? "text-muted" : "opacity-70")}>Senza quota, la precedenza va all&apos;appello più vicino.</p>}
          <FormMessage state={state} />
          <div className="flex gap-2">
            <Button type="submit" variant="dark" disabled={pending} className="h-10 flex-1">
              {pending ? "Salvo…" : "Salva"}
            </Button>
            <Button
              type="button"
              variant="dark"
              aria-label="Togli dal piano"
              disabled={removing}
              className="h-10 w-10 px-0"
              onClick={() => {
                if (window.confirm(`Togliere ${plan.examName} dal piano? Lo storico delle attività completate verrà cancellato.`)) startRemove(() => removePlan(plan.planId));
              }}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

/** "8 dic" → "l'8 dic", "12 gen" → "il 12 gen" */
function conArticolo(d: string): string {
  return /^(8|11)\b/.test(d) ? `l'${d}` : `il ${d}`;
}
