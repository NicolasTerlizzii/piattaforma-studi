"use client";

import { useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useStatusChange, StatusSelect } from "@/components/exams/status-control";
import { cn } from "@/lib/cn";
import { isNeonColor, NEON_BG } from "@/lib/colors";
import { formatShortDate } from "@/lib/core/dates";
import { EXAM_STATUSES, STATUS_LABEL, type ExamStatus } from "@/lib/core/exam-status";
import { mergeOrder } from "@/lib/core/reorder";
import { reorderExams } from "../actions";
import { formatVideo, type ViewExam } from "./exam-views";

type Over = { status: ExamStatus; index: number };

/**
 * Nuovo ordine completo dopo aver messo `id` nella colonna `status` alla posizione `index`
 * (contando solo le altre carte di quella colonna).
 */
function placeIn(order: string[], list: ViewExam[], id: string, status: ExamStatus, index: number): string[] {
  const statusOf = new Map(list.map((e) => [e.id, e.status]));
  const rest = order.filter((x) => x !== id);
  const column = rest.filter((x) => statusOf.get(x) === status);
  if (column.length === 0) return [...rest, id];
  const anchor = index < column.length ? rest.indexOf(column[index]) : rest.indexOf(column[column.length - 1]) + 1;
  return [...rest.slice(0, anchor), id, ...rest.slice(anchor)];
}

export function ExamKanban({ exams, allIds }: { exams: ViewExam[]; allIds: string[] }) {
  const [list, setStatus] = useOptimistic(exams, (cur, m: { id: string; status: ExamStatus }) =>
    cur.map((e) => (e.id === m.id ? { ...e, status: m.status } : e)),
  );
  const { change, dialog } = useStatusChange((id, status) => setStatus({ id, status }));
  const serverOrder = useMemo(() => exams.map((e) => e.id), [exams]);
  const [order, setOrder] = useState(serverOrder);
  const [prev, setPrev] = useState(serverOrder);
  if (serverOrder !== prev) {
    setPrev(serverOrder);
    setOrder(serverOrder);
  }
  const [, start] = useTransition();
  const [over, setOver] = useState<Over | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const columns = useRef<Partial<Record<ExamStatus, HTMLElement | null>>>({});
  const cards = useRef(new Map<string, HTMLElement>());

  const byId = new Map(list.map((e) => [e.id, e]));
  const ordered = order.map((id) => byId.get(id)).filter((e): e is ViewExam => Boolean(e));

  function saveOrder(next: string[]) {
    setOrder(next);
    start(() => reorderExams(mergeOrder(allIds, next)));
  }

  /** Sposta l'esame nella colonna e posizione date; cambia lo stato se serve */
  function place(exam: ViewExam, status: ExamStatus, index: number) {
    const next = placeIn(order, ordered, exam.id, status, index);
    if (next.some((id, i) => id !== order[i])) saveOrder(next);
    if (status !== exam.status) change(exam, status);
  }

  /** Posizione d'inserimento dal puntatore: quante carte (escluso quella trascinata) hanno il centro sopra */
  function indexAt(items: ViewExam[], y: number): number {
    let i = 0;
    for (const e of items) {
      if (e.id === draggingId) continue;
      const r = cards.current.get(e.id)?.getBoundingClientRect();
      if (r && y > r.top + r.height / 2) i++;
    }
    return i;
  }

  return (
    <div>
      {/* Telefono: salto rapido alle colonne */}
      <nav aria-label="Colonne" className="mb-3 flex gap-1.5 overflow-x-auto pb-1 lg:hidden">
        {EXAM_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => columns.current[s]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" })}
            className="h-8 shrink-0 rounded-full bg-surface-2 px-3 text-xs font-semibold"
          >
            {STATUS_LABEL[s]} <span className="text-muted">{list.filter((e) => e.status === s).length}</span>
          </button>
        ))}
      </nav>

      <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto scroll-px-5 px-5 pb-2 lg:mx-0 lg:grid lg:grid-cols-5 lg:overflow-visible lg:px-0">
        {EXAM_STATUSES.map((s) => {
          const items = ordered.filter((e) => e.status === s);
          const others = items.filter((e) => e.id !== draggingId);
          const line = over?.status === s ? over.index : null;
          return (
            <section
              key={s}
              ref={(el) => {
                columns.current[s] = el;
              }}
              aria-labelledby={`col-${s}`}
              onDragOver={(e) => {
                if (!draggingId) return;
                e.preventDefault();
                const index = indexAt(items, e.clientY);
                if (over?.status !== s || over.index !== index) setOver({ status: s, index });
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o?.status === s ? null : o));
              }}
              onDrop={(e) => {
                e.preventDefault();
                const exam = list.find((x) => x.id === draggingId);
                const index = indexAt(items, e.clientY);
                setOver(null);
                setDraggingId(null);
                if (exam) place(exam, s, index);
              }}
              className={cn(
                "flex w-[85%] max-w-80 shrink-0 snap-start flex-col gap-2 rounded-[var(--radius-card)] bg-surface p-2.5 transition-colors lg:w-auto lg:max-w-none",
                over?.status === s && "bg-surface-2 outline-2 outline-dashed outline-neon-yellow",
              )}
            >
              <h3 id={`col-${s}`} className="flex items-baseline justify-between px-1.5 pt-1 text-sm font-extrabold">
                {STATUS_LABEL[s]}
                <span className="text-xs font-semibold text-muted">{items.length}</span>
              </h3>
              {items.length === 0 && <p className="rounded-2xl border border-dashed border-line px-3 py-5 text-center text-xs text-muted">Nessun esame</p>}
              {items.map((e) => {
                const pos = others.findIndex((x) => x.id === e.id);
                return (
                  <div key={e.id} className="contents">
                    {line !== null && pos === line && <DropLine />}
                    <KanbanCard
                      exam={e}
                      ref={(el) => {
                        if (el) cards.current.set(e.id, el);
                        else cards.current.delete(e.id);
                      }}
                      onMove={(to) => place(e, to, Number.MAX_SAFE_INTEGER)}
                      onMoveUp={pos > 0 ? () => place(e, s, pos - 1) : undefined}
                      onMoveDown={pos >= 0 && pos < others.length - 1 ? () => place(e, s, pos + 1) : undefined}
                      onDragStart={() => {
                        setDraggingId(e.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setOver(null);
                      }}
                    />
                  </div>
                );
              })}
              {line !== null && line >= others.length && items.length > 0 && <DropLine />}
            </section>
          );
        })}
      </div>
      {dialog}
    </div>
  );
}

function DropLine() {
  return <div aria-hidden className="-my-[3px] h-0.5 rounded-full bg-neon-yellow" />;
}

function KanbanCard({
  exam,
  ref,
  onMove,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragEnd,
}: {
  exam: ViewExam;
  ref: React.Ref<HTMLElement>;
  onMove: (s: ExamStatus) => void;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const passed = exam.status === "sostenuto";
  const tone = isNeonColor(exam.color) ? exam.color : "yellow";
  return (
    <article
      ref={ref}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", exam.id);
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      className={cn(
        "relative cursor-grab rounded-2xl p-3 active:cursor-grabbing",
        passed ? "border border-line bg-black text-ink" : [NEON_BG[tone], "text-black"],
      )}
    >
      <div className="flex items-start gap-1">
        <Link href={`/esami/${exam.id}`} draggable={false} className="min-w-0 flex-1 break-words text-sm font-bold leading-tight after:absolute after:inset-0 after:rounded-2xl">
          {exam.name}
        </Link>
        <StatusSelect exam={exam} onChange={onMove} onMoveUp={onMoveUp} onMoveDown={onMoveDown} variant="icon" className="relative z-10 -mr-1 -mt-1" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1 text-[11px] font-bold">
        <span className={cn("rounded-full px-2 py-0.5 font-extrabold", passed ? "border border-line text-ink" : "bg-black text-white")}>
          {exam.cfu} CFU
        </span>
        {exam.year && <Pill passed={passed}>{exam.year}° anno</Pill>}
        {passed ? (
          <span className="rounded-full bg-neon-green px-2 text-black">{exam.kind === "idoneita" ? "Idoneo" : `${exam.grade}${exam.honors ? "L" : ""}`}</span>
        ) : (
          exam.nextSession && <Pill passed={passed}>Appello {formatShortDate(exam.nextSession)}</Pill>
        )}
      </div>
      {!passed && exam.kind === "esame" && exam.lessonCount > 0 && (
        <p className="mt-2 text-[11px] font-semibold opacity-70">
          {Math.round(exam.progress * 100)}% di {exam.lessonCount} lezioni · {formatVideo(exam.videoSec)}
        </p>
      )}
    </article>
  );
}

function Pill({ children, passed }: { children: React.ReactNode; passed: boolean }) {
  return <span className={passed ? "rounded-full border border-line px-2 text-muted" : "rounded-full bg-black/15 px-2"}>{children}</span>;
}
