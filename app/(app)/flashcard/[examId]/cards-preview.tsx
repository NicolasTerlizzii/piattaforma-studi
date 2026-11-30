"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { inputClass } from "@/components/ui/field";
import { cn } from "@/lib/cn";
import { saveCards, type CardInput } from "../actions";

type Row = CardInput & { keep: boolean };

/** Anteprima modificabile di più carte (elenco incollato o generate con l'AI) */
export function CardsPreview({
  examId,
  lessonId,
  source,
  initial,
  onDone,
}: {
  examId: string;
  lessonId: string | null;
  source: "importata" | "ai";
  initial: CardInput[];
  onDone?: () => void;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() => initial.map((c) => ({ ...c, keep: true })));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const kept = rows.filter((r) => r.keep && r.front.trim() && r.back.trim());
  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function save() {
    setError(null);
    start(async () => {
      const res = await saveCards(examId, lessonId, source, kept.map(({ front, back }) => ({ front, back })));
      if (res.error) return setError(res.error);
      onDone?.();
      router.push(`/flashcard/${examId}?scheda=carte`);
    });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-bold">
          {kept.length} di {rows.length} carte selezionate
        </p>
        <button type="button" className="text-xs font-bold text-muted hover:text-white" onClick={() => setRows((rs) => rs.map((r) => ({ ...r, keep: !rs.every((x) => x.keep) })))}>
          {rows.every((r) => r.keep) ? "Deseleziona tutte" : "Seleziona tutte"}
        </button>
      </div>
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className={cn("flex gap-3 rounded-3xl border border-line p-3", !r.keep && "opacity-45")}>
            <button
              type="button"
              role="checkbox"
              aria-checked={r.keep}
              aria-label={`Tieni la carta ${i + 1}`}
              onClick={() => update(i, { keep: !r.keep })}
              className={cn("mt-1 grid size-8 shrink-0 place-items-center rounded-full border", r.keep ? "border-white bg-white text-black" : "border-line")}
            >
              <Check className="size-4" />
            </button>
            <div className="grid min-w-0 flex-1 gap-2 md:grid-cols-2">
              <textarea aria-label={`Domanda ${i + 1}`} value={r.front} onChange={(e) => update(i, { front: e.target.value })} rows={2} maxLength={4000} className={cn(inputClass, "h-auto py-2 text-sm")} />
              <textarea aria-label={`Risposta ${i + 1}`} value={r.back} onChange={(e) => update(i, { back: e.target.value })} rows={2} maxLength={4000} className={cn(inputClass, "h-auto py-2 text-sm")} />
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="text-sm font-semibold text-neon-pink">{error}</p>}
      <Button type="button" onClick={save} disabled={pending || !kept.length} className="sticky bottom-24 lg:bottom-4">
        {pending ? "Salvo…" : `Salva ${kept.length} carte`}
      </Button>
    </div>
  );
}
