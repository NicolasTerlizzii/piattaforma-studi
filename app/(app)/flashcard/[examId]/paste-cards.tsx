"use client";

import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, inputClass } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { parseCardList, SEPARATOR_LABEL } from "@/lib/core/cards-import";
import { CardsPreview } from "./cards-preview";

export function PasteCards({ examId, lessons }: { examId: string; lessons: { id: string; title: string }[] }) {
  const [text, setText] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [review, setReview] = useState(false);
  const parsed = useMemo(() => parseCardList(text), [text]);

  if (review) {
    return (
      <div className="max-w-4xl space-y-3">
        <button type="button" className="text-sm font-bold text-muted hover:text-white" onClick={() => setReview(false)}>
          ← Torna al testo
        </button>
        <CardsPreview examId={examId} lessonId={lessonId || null} source="importata" initial={parsed.cards} />
      </div>
    );
  }

  return (
    <div className="grid max-w-5xl gap-4 lg:grid-cols-[1fr_320px]">
      <Card tone="outline" className="space-y-4">
        <Field label="Incolla le carte" hint="Una carta per riga: domanda, separatore, risposta. Separatori: TAB, ; oppure |">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={10}
            placeholder={"PIL ; Valore dei beni e servizi finali prodotti in un anno\nInflazione ; Aumento generale e persistente dei prezzi"}
            className={cn(inputClass, "h-auto py-3 font-mono text-sm")}
          />
        </Field>
        {lessons.length > 0 && (
          <Field label="Lezione (facoltativa)">
            <select value={lessonId} onChange={(e) => setLessonId(e.target.value)} className={inputClass}>
              <option value="">Nessuna lezione</option>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </Field>
        )}
        {text.trim() && (
          <div className="space-y-2 text-sm">
            <p className="font-semibold">
              {parsed.cards.length} carte riconosciute
              {parsed.separator ? ` · separatore: ${SEPARATOR_LABEL[parsed.separator]}` : ""}
            </p>
            {parsed.errors.length > 0 && (
              <ul className="space-y-1 rounded-2xl bg-surface-2 p-3 text-xs">
                {parsed.errors.slice(0, 8).map((e) => (
                  <li key={`${e.line}-${e.text}`}>
                    <b className="text-neon-pink">Riga {e.line}:</b> {e.reason} <span className="text-muted">({e.text.slice(0, 60)})</span>
                  </li>
                ))}
                {parsed.errors.length > 8 && <li className="text-muted">…e altre {parsed.errors.length - 8}</li>}
              </ul>
            )}
          </div>
        )}
        <Button type="button" disabled={!parsed.cards.length} onClick={() => setReview(true)}>
          Controlla {parsed.cards.length || ""} carte
        </Button>
      </Card>
      <Card tone="outline" className="h-fit space-y-3 text-sm">
        <p className="font-bold">Da Quizlet</p>
        <p className="text-muted">Apri il set → ⋯ → Esporta. Lascia &quot;Tab&quot; tra termine e definizione e &quot;Nuova riga&quot; tra le carte, poi copia e incolla qui.</p>
        <p className="font-bold">Da Anki</p>
        <p className="text-muted">File → Esporta → &quot;Note in testo semplice (.txt)&quot;. Apri il file, copia tutto e incollalo qui: eventuali tag vengono ignorati.</p>
      </Card>
    </div>
  );
}
