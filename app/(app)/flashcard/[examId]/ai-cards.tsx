"use client";

import { useActionState, useState } from "react";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FormError, inputClass } from "@/components/ui/field";
import { Stepper } from "@/components/forms/stepper";
import { cn } from "@/lib/cn";
import { generateCards } from "../actions";
import { CardsPreview } from "./cards-preview";

export function AiCards({
  examId,
  lessons,
  configured,
  limits,
}: {
  examId: string;
  lessons: { id: string; title: string }[];
  configured: boolean;
  limits: { maxChars: number; minCards: number; maxCards: number };
}) {
  const [state, action, pending] = useActionState(generateCards.bind(null, examId), undefined);
  const [notes, setNotes] = useState("");
  const [count, setCount] = useState(15);
  const [lessonId, setLessonId] = useState("");
  const [discarded, setDiscarded] = useState<unknown>(null);

  if (!configured) {
    return (
      <Card tone="outline" className="max-w-2xl space-y-2">
        <p className="font-bold">Generazione con l&apos;AI non ancora attiva</p>
        <p className="text-sm text-muted">
          Serve una chiave API di Anthropic: creala su console.anthropic.com e aggiungila su Vercel (progetto → Settings → Environment Variables) come{" "}
          <code className="rounded bg-surface-2 px-1">ANTHROPIC_API_KEY</code>, poi rifai il deploy. Il resto delle flashcard funziona già.
        </p>
      </Card>
    );
  }

  if (state?.cards && discarded !== state) {
    return (
      <div className="max-w-4xl space-y-3">
        <button type="button" className="text-sm font-bold text-muted hover:text-white" onClick={() => setDiscarded(state)}>
          ← Torna agli appunti
        </button>
        <p className="text-sm text-muted">Controlla le carte proposte: modificale o togli la spunta a quelle che non ti servono.</p>
        <CardsPreview examId={examId} lessonId={lessonId || null} source="ai" initial={state.cards} />
      </div>
    );
  }

  return (
    <Card tone="outline" className="max-w-3xl">
      <form action={action} className="space-y-4">
        <Field label="Appunti" hint={`${notes.length.toLocaleString("it-IT")} / ${limits.maxChars.toLocaleString("it-IT")} caratteri · incolla il testo di appunti, slide o trascrizioni`}>
          <textarea
            name="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={12}
            maxLength={limits.maxChars}
            required
            className={cn(inputClass, "h-auto py-3 text-sm")}
          />
        </Field>
        <div className="flex flex-wrap items-end gap-4">
          {lessons.length > 0 && (
            <Field label="Lezione (facoltativa)" className="min-w-56 flex-1">
              <select name="lesson_id" value={lessonId} onChange={(e) => setLessonId(e.target.value)} className={inputClass}>
                <option value="">Nessuna lezione</option>
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div>
            <span className="mb-1.5 block text-sm font-semibold">Quante carte</span>
            <input type="hidden" name="count" value={count} />
            <Stepper label="numero di carte" value={count} onChange={setCount} min={limits.minCards} max={limits.maxCards} step={5} />
          </div>
        </div>
        <FormError message={state?.error} />
        <Button type="submit" disabled={pending || notes.trim().length < 80}>
          <Sparkles className="size-4" /> {pending ? "Genero le carte…" : "Genera carte"}
        </Button>
        <p className="text-xs text-muted">Le carte non vengono salvate finché non le controlli. Ogni generazione costa meno di un centesimo.</p>
      </form>
    </Card>
  );
}
