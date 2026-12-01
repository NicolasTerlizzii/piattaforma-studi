"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowUp, Plus, Square, X } from "lucide-react";
import { Star } from "@/components/ui/star";
import { renderCardText } from "@/lib/core/card-text";
import { formatDollars } from "@/lib/assistant/cost";
import type { Proposal } from "@/lib/assistant/proposals";
import { ProposalCard, type ProposalStatus } from "./proposal-card";

type Msg = {
  id: string;
  role: "user" | "assistant";
  content: string;
  tool?: string;
  proposals?: { proposal: Proposal; status: ProposalStatus }[];
  error?: string;
  /** messaggio solo informativo (esito di una conferma): va nella cronologia, non è una domanda */
  note?: boolean;
};

const KEY = "piattaforma-studi:assistente";
const MAX_STORED = 40;
const HIDDEN_ON = ["/flashcard/ripasso"];

function load(): Msg[] {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Msg[]) : [];
  } catch {
    return [];
  }
}

function suggestions(path: string): string[] {
  if (/^\/esami\/[0-9a-f-]{36}/i.test(path))
    return ["Quanto mi manca a questo esame?", "Quali lezioni non hanno la durata?", "Quando sono i prossimi appelli?", "Fammi 8 flashcard sulle prime lezioni"];
  if (path.startsWith("/pianificatore")) return ["Cosa studio oggi?", "Sono in tempo per gli esami nel piano?", "Cosa ho in programma questa settimana?"];
  if (path.startsWith("/amministrazione")) return ["Quali scadenze ho nei prossimi 30 giorni?", "Quanto devo ancora pagare?"];
  if (path.startsWith("/flashcard")) return ["Quante carte devo ripassare oggi?", "Fammi 10 flashcard su Marketing"];
  return ["Cosa studio oggi?", "Quando è il mio prossimo appello e dove?", "Quanti CFU mi mancano e qual è la mia media?", "Quante videolezioni ha Marketing?"];
}

/** Bolla dell'assistente AI, visibile in tutte le pagine dell'app */
export function Assistant({ configured }: { configured: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lettura una tantum di localStorage dopo l'idratazione
    setMessages(load());
    loaded.current = true;
    // su telefono l'assistente si apre dalla barra in basso
    const openFromNav = () => setOpen(true);
    window.addEventListener("apri-assistente", openFromNav);
    return () => window.removeEventListener("apri-assistente", openFromNav);
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(KEY, JSON.stringify(messages.slice(-MAX_STORED)));
    } catch {
      /* spazio esaurito o navigazione privata */
    }
  }, [messages]);
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const hints = useMemo(() => suggestions(pathname), [pathname]);
  if (HIDDEN_ON.some((p) => pathname.startsWith(p))) return null;

  const update = (id: string, fn: (m: Msg) => Msg) => setMessages((ms) => ms.map((m) => (m.id === id ? fn(m) : m)));

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setInput("");
    setInfo(null);
    const userMsg: Msg = { id: crypto.randomUUID(), role: "user", content: question };
    const reply: Msg = { id: crypto.randomUUID(), role: "assistant", content: "" };
    const history = [...messages, userMsg];
    setMessages([...history, reply]);
    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch("/api/assistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          page: pathname,
          messages: history.filter((m) => m.content.trim()).map((m) => ({ role: m.note ? "user" : m.role, content: m.content })),
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        update(reply.id, (m) => ({ ...m, error: data?.error ?? "Qualcosa è andato storto. Riprova." }));
        return;
      }
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const e = JSON.parse(line);
          if (e.type === "text") update(reply.id, (m) => ({ ...m, content: m.content + e.delta, tool: undefined }));
          else if (e.type === "tool") update(reply.id, (m) => ({ ...m, tool: e.label }));
          else if (e.type === "proposal")
            update(reply.id, (m) => ({ ...m, proposals: [...(m.proposals ?? []), { proposal: e.proposal, status: "pending" }] }));
          else if (e.type === "error") update(reply.id, (m) => ({ ...m, error: e.message, tool: undefined }));
          else if (e.type === "done") setInfo(`${formatDollars(e.cost)} · ${e.remaining} messaggi rimasti oggi`);
        }
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError") update(reply.id, (m) => ({ ...m, error: "Connessione interrotta. Riprova." }));
    } finally {
      update(reply.id, (m) => ({ ...m, tool: undefined }));
      setBusy(false);
      abortRef.current = null;
    }
  }

  function resolveProposal(msgId: string, proposalId: string, status: ProposalStatus, note: string) {
    setMessages((ms) => [
      ...ms.map((m) =>
        m.id === msgId ? { ...m, proposals: m.proposals?.map((p) => (p.proposal.id === proposalId ? { ...p, status } : p)) } : m,
      ),
      { id: crypto.randomUUID(), role: "user", content: `[${note}]`, note: true },
    ]);
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Apri l'assistente"
          className="fixed bottom-6 right-6 z-40 hidden size-14 place-items-center rounded-full bg-neon-pink text-black shadow-lg shadow-black/50 transition-transform hover:scale-105 lg:grid"
        >
          <Star className="size-8" points={8} inner={0.18} />
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Assistente"
          className="fixed inset-0 z-50 flex flex-col bg-bg lg:inset-auto lg:bottom-6 lg:right-6 lg:top-6 lg:w-[420px] lg:rounded-[var(--radius-card)] lg:border lg:border-line lg:shadow-2xl lg:shadow-black"
          style={{ paddingTop: "env(safe-area-inset-top)" }}
        >
          <header className="flex items-center gap-3 border-b border-line px-4 py-3">
            <span className="grid size-9 place-items-center rounded-full bg-neon-pink text-black">
              <Star className="size-5" points={8} inner={0.18} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-bold leading-tight">Assistente</p>
              <p className="truncate text-xs text-muted">{info ?? "Chiedimi di esami, lezioni, appelli, piano e flashcard"}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                abortRef.current?.abort();
                setMessages([]);
                setInfo(null);
              }}
              aria-label="Nuova chat"
              title="Nuova chat"
              className="grid size-9 place-items-center rounded-full hover:bg-surface-2"
            >
              <Plus className="size-5" />
            </button>
            <button type="button" onClick={() => setOpen(false)} aria-label="Chiudi l'assistente" className="grid size-9 place-items-center rounded-full hover:bg-surface-2">
              <X className="size-5" />
            </button>
          </header>

          <div ref={listRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4" aria-live="polite">
            {!configured ? (
              <div className="rounded-3xl bg-surface p-4 text-sm">
                <p className="font-bold">Assistente non ancora attivo</p>
                <p className="mt-1 text-muted">Serve la chiave API di Anthropic su Vercel (variabile ANTHROPIC_API_KEY), poi un nuovo deploy.</p>
              </div>
            ) : messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm text-muted">Ciao! Posso dirti cosa studiare, quanto ti manca, quando e dove sono gli appelli, e preparare flashcard. Prova con:</p>
                <div className="flex flex-col items-start gap-2">
                  {hints.map((h) => (
                    <button key={h} type="button" onClick={() => send(h)} className="rounded-full border border-line px-3.5 py-2 text-left text-sm hover:bg-surface-2">
                      {h}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) =>
                m.note ? (
                  <p key={m.id} className="text-center text-xs text-muted">
                    {m.content.replace(/^\[|\]$/g, "")}
                  </p>
                ) : m.role === "user" ? (
                  <div key={m.id} className="ml-10 rounded-3xl rounded-br-md bg-white px-4 py-2.5 text-sm text-black">
                    <p className="whitespace-pre-wrap break-words">{m.content}</p>
                  </div>
                ) : (
                  <div key={m.id} className="mr-6 space-y-2">
                    {m.content && (
                      <div className="card-html rounded-3xl rounded-bl-md bg-surface px-4 py-2.5 text-sm [overflow-wrap:anywhere]" dangerouslySetInnerHTML={{ __html: renderCardText(m.content) }} />
                    )}
                    {m.tool && <p className="animate-pulse px-1 text-xs text-muted">{m.tool}</p>}
                    {!m.content && !m.tool && !m.error && !m.proposals?.length && busy && <p className="animate-pulse px-1 text-xs text-muted">Sto pensando…</p>}
                    {m.proposals?.map(({ proposal, status }) => (
                      <ProposalCard key={proposal.id} proposal={proposal} status={status} onResolved={(s, note) => resolveProposal(m.id, proposal.id, s, note)} />
                    ))}
                    {m.error && <p className="rounded-2xl bg-neon-pink px-3 py-2 text-xs font-semibold text-black">{m.error}</p>}
                  </div>
                ),
              )
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void send(input);
            }}
            className="flex items-end gap-2 border-t border-line p-3"
            style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
          >
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              maxLength={2000}
              disabled={!configured}
              placeholder={configured ? "Scrivi una domanda…" : "Assistente non attivo"}
              aria-label="Messaggio per l'assistente"
              className="max-h-32 min-h-11 flex-1 resize-none rounded-3xl border border-line bg-surface px-4 py-2.5 text-base focus:border-white focus:outline-none disabled:opacity-50"
            />
            {busy ? (
              <button type="button" onClick={() => abortRef.current?.abort()} aria-label="Interrompi" className="grid size-11 shrink-0 place-items-center rounded-full border border-line">
                <Square className="size-4 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!configured || !input.trim()}
                aria-label="Invia"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-black disabled:opacity-40"
              >
                <ArrowUp className="size-5" />
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}
