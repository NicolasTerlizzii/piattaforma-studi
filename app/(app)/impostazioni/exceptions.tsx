"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { formatShortDate } from "@/lib/core/dates";
import { formatMinutes } from "@/lib/core/time";
import { FormMessage } from "../esami/_components/form-message";
import { addException, deleteException } from "./actions";

type Exception = { id: string; date: string; minutes: number; note: string | null; start_time: string | null };

export function Exceptions({ items, today }: { items: Exception[]; today: string }) {
  const [state, action, pending] = useActionState(addException, undefined);
  const [removing, start] = useTransition();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <Card tone="outline" className="space-y-4">
      <div>
        <CardTitle>Giorni speciali</CardTitle>
        <p className="mt-1 text-sm text-muted">Vacanze, lavoro, giorni pieni: il piano usa queste ore al posto di quelle settimanali.</p>
      </div>
      <form ref={ref} action={action} className="grid gap-2 sm:grid-cols-[10rem_5rem_7rem_1fr_auto]">
        <Input name="date" type="date" min={today} required aria-label="Data" />
        <Input name="hours" inputMode="decimal" defaultValue="0" aria-label="Ore disponibili" placeholder="Ore" />
        <Input name="start_time" type="time" step={1800} aria-label="Dalle ore (facoltativo)" title="Dalle ore (facoltativo)" />
        <Input name="note" placeholder="Nota (es. vacanza)" aria-label="Nota" maxLength={200} />
        <Button type="submit" disabled={pending} className="h-12">
          Aggiungi
        </Button>
      </form>
      <FormMessage state={state} />
      {items.length > 0 && (
        <ul className="divide-y divide-line">
          {items.map((e) => (
            <li key={e.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <span>
                <b>{formatShortDate(e.date)}</b> · {e.minutes ? formatMinutes(e.minutes) : "riposo"}
                {e.minutes && e.start_time ? ` dalle ${e.start_time.slice(0, 5)}` : ""}
                {e.note ? <span className="text-muted"> · {e.note}</span> : null}
              </span>
              <button type="button" disabled={removing} onClick={() => start(() => deleteException(e.id))} aria-label={`Elimina eccezione del ${formatShortDate(e.date)}`} className="grid size-8 place-items-center rounded-full hover:bg-surface-2">
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
