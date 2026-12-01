"use client";

import { useState, useTransition } from "react";
import { CalendarPlus, Check, Copy, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { disableCalendar, regenerateCalendarToken } from "./actions";

export function CalendarFeed({ token, host }: { token: string | null; host: string }) {
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const path = token ? `${host}/calendario/${token}.ics` : null;

  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      setError(null);
      const res = await fn();
      if (res.error) setError(res.error);
    });

  return (
    <Card tone="outline" className="space-y-4" id="calendario">
      <div>
        <CardTitle>Calendario Apple</CardTitle>
        <p className="mt-1 text-sm text-muted">
          Nel Calendario di iPhone e Mac finisce solo quello che scegli tu: tocca 📅 su un appello, una scadenza o un giorno del piano. Gli eventi e i promemoria
          chiesti all&apos;assistente ci vanno sempre. Si aggiorna da solo.
        </p>
      </div>

      {path ? (
        <>
          <div className="flex flex-wrap gap-2">
            <a href={`webcal://${path}`} className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-black hover:bg-white/90">
              <CalendarPlus className="size-4" /> Aggiungi a Calendario
            </a>
            <Button
              type="button"
              variant="outline"
              className="h-10"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(`https://${path}`);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 2000);
                } catch {
                  setError("Copia non riuscita: tieni premuto sul link qui sotto per copiarlo.");
                }
              }}
            >
              {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Copiato" : "Copia link"}
            </Button>
          </div>
          <p className="break-all rounded-2xl bg-surface-2 px-3 py-2 font-mono text-xs text-muted">https://{path}</p>
          <details className="text-sm">
            <summary className="cursor-pointer font-semibold">Come aggiungerlo a mano</summary>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-muted">
              <li>
                <b className="text-white">iPhone</b>: Impostazioni → Calendario → Account → Aggiungi account → Altro → Aggiungi calendario sottoscritto, poi
                incolla il link.
              </li>
              <li>
                <b className="text-white">Mac</b>: app Calendario → Archivio → Nuovo calendario in abbonamento, incolla il link e scegli aggiornamento
                &quot;Ogni ora&quot;.
              </li>
              <li>
                <b className="text-white">Google Calendar</b>: Altri calendari → + → Da URL.
              </li>
            </ul>
          </details>
          <p className="text-xs text-muted">Chi ha questo link può vedere il tuo calendario: non condividerlo. Se l&apos;hai condiviso per sbaglio, rigeneralo.</p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="ghost"
              className="h-9 text-xs"
              disabled={pending}
              onClick={() => window.confirm("Creare un nuovo link? Quello vecchio smetterà di funzionare e dovrai aggiungere di nuovo il calendario.") && run(regenerateCalendarToken)}
            >
              <RefreshCw className="size-3.5" /> Rigenera link
            </Button>
            <Button
              type="button"
              variant="ghost"
              className="h-9 text-xs text-neon-pink"
              disabled={pending}
              onClick={() => window.confirm("Disattivare il calendario? Il link smetterà di funzionare.") && run(disableCalendar)}
            >
              Disattiva
            </Button>
          </div>
        </>
      ) : (
        <Button type="button" onClick={() => run(regenerateCalendarToken)} disabled={pending} className="h-10">
          <CalendarPlus className="size-4" /> {pending ? "Attivo…" : "Attiva il calendario"}
        </Button>
      )}
      {error && <p className="text-sm font-semibold text-neon-pink">{error}</p>}
    </Card>
  );
}
