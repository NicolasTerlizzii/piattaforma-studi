"use client";

import { useOptimistic, useRef, useState } from "react";
import Link from "next/link";
import { useStatusChange, StatusSelect } from "@/components/exams/status-control";
import { cn } from "@/lib/cn";
import { isNeonColor, NEON_BG } from "@/lib/colors";
import { formatShortDate } from "@/lib/core/dates";
import { EXAM_STATUSES, STATUS_LABEL, type ExamStatus } from "@/lib/core/exam-status";
import { formatVideo, type ViewExam } from "./exam-views";

export function ExamKanban({ exams }: { exams: ViewExam[] }) {
  const [list, setStatus] = useOptimistic(exams, (cur, m: { id: string; status: ExamStatus }) =>
    cur.map((e) => (e.id === m.id ? { ...e, status: m.status } : e)),
  );
  const { change, dialog } = useStatusChange((id, status) => setStatus({ id, status }));
  const [over, setOver] = useState<ExamStatus | null>(null);
  const dragged = useRef<string | null>(null);
  const columns = useRef<Partial<Record<ExamStatus, HTMLElement | null>>>({});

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
          const items = list.filter((e) => e.status === s);
          return (
            <section
              key={s}
              ref={(el) => {
                columns.current[s] = el;
              }}
              aria-labelledby={`col-${s}`}
              onDragOver={(e) => {
                if (!dragged.current) return;
                e.preventDefault();
                setOver(s);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver((o) => (o === s ? null : o));
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const exam = list.find((x) => x.id === dragged.current);
                dragged.current = null;
                if (exam) change(exam, s);
              }}
              className={cn(
                "flex w-[85%] max-w-80 shrink-0 snap-start flex-col gap-2 rounded-[var(--radius-card)] bg-surface p-2.5 transition-colors lg:w-auto lg:max-w-none",
                over === s && "bg-surface-2 outline-2 outline-dashed outline-neon-yellow",
              )}
            >
              <h3 id={`col-${s}`} className="flex items-baseline justify-between px-1.5 pt-1 text-sm font-extrabold">
                {STATUS_LABEL[s]}
                <span className="text-xs font-semibold text-muted">{items.length}</span>
              </h3>
              {items.length === 0 && <p className="rounded-2xl border border-dashed border-line px-3 py-5 text-center text-xs text-muted">Nessun esame</p>}
              {items.map((e) => (
                <KanbanCard
                  key={e.id}
                  exam={e}
                  onMove={(to) => change(e, to)}
                  onDragStart={() => {
                    dragged.current = e.id;
                  }}
                  onDragEnd={() => {
                    dragged.current = null;
                    setOver(null);
                  }}
                />
              ))}
            </section>
          );
        })}
      </div>
      {dialog}
    </div>
  );
}

function KanbanCard({
  exam,
  onMove,
  onDragStart,
  onDragEnd,
}: {
  exam: ViewExam;
  onMove: (s: ExamStatus) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}) {
  const passed = exam.status === "sostenuto";
  const tone = isNeonColor(exam.color) ? exam.color : "yellow";
  return (
    <article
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
        <Link href={`/esami/${exam.id}`} draggable={false} className="min-w-0 flex-1 text-sm font-bold leading-tight after:absolute after:inset-0 after:rounded-2xl">
          {exam.name}
        </Link>
        <StatusSelect exam={exam} onChange={onMove} variant="icon" className="relative z-10 -mr-1 -mt-1" />
      </div>
      <div className="mt-2 flex flex-wrap gap-1 text-[11px] font-bold">
        {exam.year && <Pill passed={passed}>{exam.year}° anno</Pill>}
        <Pill passed={passed}>{exam.cfu} CFU</Pill>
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
