"use client";

import { useState, useTransition } from "react";
import { Check, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { renderCardText } from "@/lib/core/card-text";
import { formatClock } from "@/lib/core/time";
import { confirmAssistantProposal } from "@/lib/assistant/actions";
import { proposalSummary, type Proposal } from "@/lib/assistant/proposals";

export type ProposalStatus = "pending" | "done" | "cancelled" | "error";

/** Scheda di conferma per un'azione proposta dall'assistente */
export function ProposalCard({
  proposal,
  status,
  onResolved,
}: {
  proposal: Proposal;
  status: ProposalStatus;
  onResolved: (status: ProposalStatus, note: string) => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [keep, setKeep] = useState<boolean[]>(() => (proposal.kind === "flashcard" ? proposal.cards.map(() => true) : []));

  function confirm() {
    setError(null);
    const p: Proposal = proposal.kind === "flashcard" ? { ...proposal, cards: proposal.cards.filter((_, i) => keep[i]) } : proposal;
    start(async () => {
      const res = await confirmAssistantProposal(p);
      if (res.error) {
        setError(res.error);
        return;
      }
      onResolved("done", res.ok ?? "Fatto.");
    });
  }

  const done = status !== "pending";

  return (
    <div className={cn("rounded-3xl border p-4 text-sm", status === "done" ? "border-neon-green" : status === "cancelled" ? "border-line opacity-60" : "border-white")}>
      <p className="font-bold">{proposalSummary(proposal)}?</p>
      <Details proposal={proposal} keep={keep} setKeep={done ? undefined : setKeep} />
      {status === "pending" ? (
        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={confirm}
            disabled={pending || (proposal.kind === "flashcard" && !keep.some(Boolean))}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-black disabled:opacity-50"
          >
            <Check className="size-3.5" /> {pending ? "Salvo…" : "Conferma"}
          </button>
          <button
            type="button"
            onClick={() => onResolved("cancelled", `Annullato: ${proposalSummary(proposal).toLowerCase()}.`)}
            disabled={pending}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-4 text-xs font-bold hover:bg-surface-2"
          >
            <X className="size-3.5" /> Annulla
          </button>
        </div>
      ) : (
        <p className={cn("mt-2 text-xs font-bold", status === "done" ? "text-neon-green" : "text-muted")}>{status === "done" ? "✓ Salvato" : "Annullato"}</p>
      )}
      {error && <p className="mt-2 text-xs font-semibold text-neon-pink">{error}</p>}
    </div>
  );
}

function Details({ proposal: p, keep, setKeep }: { proposal: Proposal; keep: boolean[]; setKeep?: (k: boolean[]) => void }) {
  const list = "mt-2 max-h-48 space-y-1 overflow-y-auto text-xs text-muted";
  switch (p.kind) {
    case "segna_lezioni":
      return (
        <ul className={list}>
          {p.lessons.map((l) => (
            <li key={l.id}>
              • {l.title}
              {p.mode === "minuto" && p.progressSec !== undefined ? ` → ${formatClock(p.progressSec)}` : ""}
            </li>
          ))}
        </ul>
      );
    case "durate":
      return (
        <ul className={list}>
          {p.items.map((i) => (
            <li key={i.id}>
              • {i.title}: <b className="text-white">{formatClock(i.durationSec)}</b>
            </li>
          ))}
        </ul>
      );
    case "flashcard":
      return (
        <ul className="mt-2 max-h-72 space-y-2 overflow-y-auto">
          {p.cards.map((c, i) => (
            <li key={i} className={cn("flex gap-2 rounded-2xl bg-surface-2 p-2.5", !keep[i] && "opacity-40")}>
              {setKeep && (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={keep[i]}
                  aria-label={`Tieni la carta ${i + 1}`}
                  onClick={() => setKeep(keep.map((k, j) => (j === i ? !k : k)))}
                  className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border", keep[i] ? "border-white bg-white text-black" : "border-line")}
                >
                  <Check className="size-3" />
                </button>
              )}
              <div className="min-w-0 text-xs">
                <div className="card-html font-semibold" dangerouslySetInnerHTML={{ __html: renderCardText(c.front) }} />
                <div className="card-html mt-1 text-muted" dangerouslySetInnerHTML={{ __html: renderCardText(c.back) }} />
              </div>
            </li>
          ))}
        </ul>
      );
    default:
      return null;
  }
}
