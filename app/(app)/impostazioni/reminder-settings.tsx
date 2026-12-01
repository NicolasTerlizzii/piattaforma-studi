"use client";

import { useActionState, useState } from "react";
import { Backpack } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { inputClass } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { FormMessage } from "../esami/_components/form-message";
import { updateReminder } from "./actions";

/** Promemoria automatico il giorno prima di ogni appello (finisce nel Calendario Apple) */
export function ReminderSettings({ enabled, time, text }: { enabled: boolean; time: string; text: string }) {
  const [state, action, pending] = useActionState(updateReminder, undefined);
  const [on, setOn] = useState(enabled);
  return (
    <Card tone="outline" className="space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Backpack className="size-5" /> Promemoria esami
          </CardTitle>
          <p className="mt-1 text-sm text-muted">
            Il giorno prima dell&apos;appello obiettivo (o del primo appello di un esame nel piano) compare nel calendario un promemoria con avviso.
          </p>
        </div>
      </div>
      <form action={action} className="space-y-3">
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name="enabled" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-5 accent-white" />
          Attivo
        </label>
        <div className={cn("space-y-3", !on && "opacity-50")}>
          <label className="flex items-center gap-2 text-sm">
            <span className="font-semibold">Alle</span>
            <input name="time" type="time" step={900} defaultValue={time} className={cn(inputClass, "h-10 w-32")} />
            <span className="text-muted">del giorno prima</span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Cosa ricordarti</span>
            <textarea name="text" defaultValue={text} rows={3} maxLength={500} className={cn(inputClass, "h-auto py-3 text-sm")} />
          </label>
        </div>
        <FormMessage state={state} />
        <Button type="submit" disabled={pending} className="h-10">
          {pending ? "Salvo…" : "Salva promemoria"}
        </Button>
      </form>
    </Card>
  );
}
