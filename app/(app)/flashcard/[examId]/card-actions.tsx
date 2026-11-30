"use client";

import Link from "next/link";
import { useTransition } from "react";
import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { deleteCard, resetCard } from "../actions";

export function CardActions({ examId, cardId }: { examId: string; cardId: string }) {
  const [pending, start] = useTransition();
  const btn = "grid size-8 place-items-center rounded-full hover:bg-surface-2 disabled:opacity-40";
  return (
    <div className="flex shrink-0 flex-col gap-1">
      <Link href={`/flashcard/${examId}?scheda=carte&modifica=${cardId}`} scroll={false} aria-label="Modifica carta" className={btn}>
        <Pencil className="size-4" />
      </Link>
      <button
        type="button"
        aria-label="Ricomincia da capo (torna nuova)"
        title="Ricomincia da capo"
        disabled={pending}
        className={btn}
        onClick={() => window.confirm("Ricominciare da capo questa carta? Tornerà tra le nuove.") && start(() => resetCard(cardId, examId))}
      >
        <RotateCcw className="size-4" />
      </button>
      <button
        type="button"
        aria-label="Elimina carta"
        disabled={pending}
        className={btn}
        onClick={() => window.confirm("Eliminare questa carta?") && start(() => deleteCard(cardId, examId))}
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
