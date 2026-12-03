"use client";

import { useMemo, useOptimistic, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp } from "lucide-react";
import { StatusSelect, useStatusChange } from "@/components/exams/status-control";
import { cn } from "@/lib/cn";
import { NEON_BG, isNeonColor } from "@/lib/colors";
import { EXAM_STATUSES, type ExamStatus } from "@/lib/core/exam-status";
import { formatVideo, type ViewExam } from "./exam-views";

type SortKey = "nome" | "anno" | "stato" | "lezioni" | "ore";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "nome", label: "Nome esame" },
  { key: "anno", label: "Anno" },
  { key: "stato", label: "Stato" },
  { key: "lezioni", label: "N° videolezioni" },
  { key: "ore", label: "Ore di video" },
];

const GRID = "sm:grid sm:grid-cols-[minmax(0,1fr)_4.5rem_10.5rem_7.5rem_7rem] sm:items-center sm:gap-3";

function compare(a: ViewExam, b: ViewExam, key: SortKey): number {
  switch (key) {
    case "nome":
      return a.name.localeCompare(b.name, "it");
    case "anno":
      return (a.year ?? 99) - (b.year ?? 99);
    case "stato":
      return EXAM_STATUSES.indexOf(a.status) - EXAM_STATUSES.indexOf(b.status);
    case "lezioni":
      return a.lessonCount - b.lessonCount;
    case "ore":
      return a.videoSec - b.videoSec;
  }
}

export function ExamList({ exams }: { exams: ViewExam[] }) {
  const [list, setStatus] = useOptimistic(exams, (cur, m: { id: string; status: ExamStatus }) =>
    cur.map((e) => (e.id === m.id ? { ...e, status: m.status } : e)),
  );
  const { change, dialog } = useStatusChange((id, status) => setStatus({ id, status }));
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: "anno", dir: 1 });
  const rows = useMemo(
    () => [...list].sort((a, b) => compare(a, b, sort.key) * sort.dir || a.name.localeCompare(b.name, "it")),
    [list, sort],
  );
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  const totalLessons = rows.reduce((a, e) => a + e.lessonCount, 0);
  const totalSec = rows.reduce((a, e) => a + e.videoSec, 0);

  return (
    <div>
      {/* Telefono: ordinamento con un menu */}
      <label className="mb-3 flex items-center gap-2 text-xs font-semibold text-muted sm:hidden">
        Ordina per
        <select
          value={`${sort.key}:${sort.dir}`}
          onChange={(e) => {
            const [key, dir] = e.target.value.split(":");
            setSort({ key: key as SortKey, dir: dir === "-1" ? -1 : 1 });
          }}
          className="h-8 rounded-full border border-line bg-black px-3 text-xs font-bold text-white"
        >
          {SORTS.flatMap((s) => [
            <option key={`${s.key}:1`} value={`${s.key}:1`}>
              {s.label} ↑
            </option>,
            <option key={`${s.key}:-1`} value={`${s.key}:-1`}>
              {s.label} ↓
            </option>,
          ])}
        </select>
      </label>

      <div role="table" aria-label="Esami" className="overflow-hidden rounded-[var(--radius-card)] border border-line">
        <div role="row" className={cn("hidden border-b border-line bg-surface px-4 py-2.5 text-xs font-bold text-muted", GRID)}>
          {SORTS.map((s) => (
            <span role="columnheader" key={s.key} aria-sort={sort.key === s.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={cn(s.key === "lezioni" || s.key === "ore" ? "text-right" : "")}>
              <button type="button" onClick={() => toggle(s.key)} className={cn("inline-flex items-center gap-1 hover:text-white", sort.key === s.key && "text-white")}>
                {s.label}
                {sort.key === s.key && (sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)}
              </button>
            </span>
          ))}
        </div>
        <div role="rowgroup" className="divide-y divide-line">
          {rows.map((e) => (
            <div role="row" key={e.id} className={cn("bg-black px-4 py-3", GRID)}>
              <div role="cell" className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden className={cn("size-2.5 shrink-0 rounded-full", isNeonColor(e.color) ? NEON_BG[e.color] : NEON_BG.yellow)} />
                <Link href={`/esami/${e.id}`} className="truncate text-sm font-bold hover:underline">
                  {e.name}
                </Link>
                {e.status === "sostenuto" && (
                  <span className="shrink-0 rounded-full bg-neon-green px-2 text-[11px] font-extrabold text-black">
                    {e.kind === "idoneita" ? "Idoneo" : `${e.grade}${e.honors ? "L" : ""}`}
                  </span>
                )}
              </div>
              {/* Telefono: dettagli su una seconda riga */}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 pl-5 text-xs text-muted sm:contents">
                <span role="cell" className="sm:text-sm sm:text-ink">
                  {e.year ? `${e.year}° anno` : "—"}
                </span>
                <span role="cell">
                  <StatusSelect exam={e} onChange={(s) => change(e, s)} />
                </span>
                <span role="cell" className="tabular-nums sm:text-right sm:text-sm sm:text-ink">
                  {e.lessonCount}
                  <span className="sm:hidden">
                    {e.lessonCount === 1 ? " lezione" : " lezioni"}
                    {e.videoSec > 0 && ` · ${formatVideo(e.videoSec)}`}
                  </span>
                </span>
                <span role="cell" className="hidden tabular-nums sm:block sm:text-right sm:text-sm sm:text-ink">
                  {formatVideo(e.videoSec)}
                </span>
              </div>
            </div>
          ))}
        </div>
        <div role="row" className={cn("flex justify-between border-t border-line bg-surface px-4 py-2.5 text-xs font-bold", GRID)}>
          <span role="cell">{rows.length} esami</span>
          <span role="cell" className="hidden sm:block" />
          <span role="cell" className="hidden sm:block" />
          <span role="cell" className="tabular-nums sm:text-right">
            {totalLessons} lezioni<span className="sm:hidden"> · {formatVideo(totalSec)}</span>
          </span>
          <span role="cell" className="hidden tabular-nums sm:block sm:text-right">
            {formatVideo(totalSec)}
          </span>
        </div>
      </div>
      {dialog}
    </div>
  );
}
