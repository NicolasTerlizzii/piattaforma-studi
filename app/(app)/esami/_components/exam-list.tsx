"use client";

import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Columns3, GripVertical, ListOrdered } from "lucide-react";
import { useSortable } from "@/components/sortable/use-sortable";
import { StatusSelect, useStatusChange } from "@/components/exams/status-control";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { NEON_BG, isNeonColor } from "@/lib/colors";
import { COLUMN_LABEL, DEFAULT_EXAM_COLUMNS, columnPanelOrder, gridTemplate, type ExamColumn } from "@/lib/core/exam-columns";
import { EXAM_STATUSES, type ExamStatus } from "@/lib/core/exam-status";
import { mergeOrder } from "@/lib/core/reorder";
import { reorderExams, setExamListColumns } from "../actions";
import { formatVideo, type ViewExam } from "./exam-views";

type SortKey = "nome" | ExamColumn;
type Sort = { key: SortKey; dir: 1 | -1 } | null;
const SORT_LABEL: Record<SortKey, string> = { nome: "Nome esame", ...COLUMN_LABEL };
const NUMERIC: ExamColumn[] = ["cfu", "lezioni", "ore"];

/** Sopra sm la riga è una griglia con le colonne scelte (--cols); sotto è una scheda su due righe */
const GRID = "sm:grid sm:[grid-template-columns:var(--cols)] sm:items-center sm:gap-3";

function compare(a: ViewExam, b: ViewExam, key: SortKey): number {
  switch (key) {
    case "nome":
      return a.name.localeCompare(b.name, "it");
    case "anno":
      return (a.year ?? 99) - (b.year ?? 99);
    case "cfu":
      return a.cfu - b.cfu;
    case "stato":
      return EXAM_STATUSES.indexOf(a.status) - EXAM_STATUSES.indexOf(b.status);
    case "lezioni":
      return a.lessonCount - b.lessonCount;
    case "ore":
      return a.videoSec - b.videoSec;
  }
}

/** Mantiene uno stato locale riallineato quando cambiano i dati dal server */
function useSynced<T>(value: T) {
  const [state, setState] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setState(value);
  }
  return [state, setState] as const;
}

export function ExamList({ exams, allIds, columns: savedColumns }: { exams: ViewExam[]; allIds: string[]; columns: ExamColumn[] }) {
  const [list, setStatus] = useOptimistic(exams, (cur, m: { id: string; status: ExamStatus }) =>
    cur.map((e) => (e.id === m.id ? { ...e, status: m.status } : e)),
  );
  const { change, dialog } = useStatusChange((id, status) => setStatus({ id, status }));
  const [order, setOrder] = useSynced(useMemo(() => exams.map((e) => e.id), [exams]));
  const [columns, setColumns] = useSynced(savedColumns);
  const [sort, setSort] = useState<Sort>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [saving, start] = useTransition();

  const byId = useMemo(() => new Map(list.map((e) => [e.id, e])), [list]);
  const mine = useMemo(() => order.map((id) => byId.get(id)).filter((e): e is ViewExam => Boolean(e)), [order, byId]);
  const rows = useMemo(
    () => (sort ? [...mine].sort((a, b) => compare(a, b, sort.key) * sort.dir || a.name.localeCompare(b.name, "it")) : mine),
    [mine, sort],
  );
  const personal = sort === null;

  const rowSort = useSortable({
    items: rows,
    getId: (e) => e.id,
    onReorder: (next) => {
      const ids = next.map((e) => e.id);
      setOrder(ids);
      start(() => reorderExams(mergeOrder(allIds, ids)));
    },
  });

  function saveColumns(next: ExamColumn[]) {
    setColumns(next);
    start(() => setExamListColumns(next));
  }
  const colSort = useSortable({ items: columns, getId: (c) => c, onReorder: saveColumns, axis: "x" });

  const toggle = (key: SortKey) => setSort((s) => (s?.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  const totalLessons = rows.reduce((a, e) => a + e.lessonCount, 0);
  const totalSec = rows.reduce((a, e) => a + e.videoSec, 0);
  const totalCfu = rows.reduce((a, e) => a + e.cfu, 0);
  const sortIcon = (key: SortKey) => (sort?.key === key ? sort.dir === 1 ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" /> : null);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSort(null)}
          aria-pressed={personal}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-colors",
            personal ? "bg-neon-yellow text-black" : "border border-line text-ink hover:bg-surface-2",
          )}
        >
          <ListOrdered className="size-3.5" /> Il mio ordine
        </button>
        {/* Telefono: ordinamento al volo con un menu */}
        <select
          value={sort ? `${sort.key}:${sort.dir}` : "mio"}
          onChange={(e) => {
            if (e.target.value === "mio") return setSort(null);
            const [key, dir] = e.target.value.split(":");
            setSort({ key: key as SortKey, dir: dir === "-1" ? -1 : 1 });
          }}
          aria-label="Ordina per"
          className="h-8 min-w-0 flex-1 rounded-full border border-line bg-black px-3 text-xs font-bold text-white sm:hidden"
        >
          <option value="mio">Ordina per…</option>
          {(["nome", ...columns] as SortKey[]).flatMap((k) => [
            <option key={`${k}:1`} value={`${k}:1`}>
              {SORT_LABEL[k]} ↑
            </option>,
            <option key={`${k}:-1`} value={`${k}:-1`}>
              {SORT_LABEL[k]} ↓
            </option>,
          ])}
        </select>
        <span className="hidden text-xs text-muted sm:inline">
          {personal ? "Trascina ⋮⋮ per spostare righe e colonne" : "Ordinamento temporaneo: torna al tuo ordine quando vuoi"}
        </span>
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="ml-auto inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-semibold hover:bg-surface-2"
        >
          <Columns3 className="size-3.5" /> Colonne
        </button>
      </div>

      <div
        role="table"
        aria-label="Esami"
        style={{ "--cols": gridTemplate(columns, personal) } as React.CSSProperties}
        className={cn("overflow-hidden rounded-[var(--radius-card)] border border-line", saving && "opacity-90")}
      >
        <div role="row" className={cn("hidden border-b border-line bg-surface px-4 py-2.5 text-xs font-bold text-muted", GRID)}>
          {personal && <span role="columnheader" aria-label="Sposta" />}
          <span role="columnheader" aria-sort={sort?.key === "nome" ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
            <button type="button" onClick={() => toggle("nome")} className={cn("inline-flex items-center gap-1 hover:text-white", sort?.key === "nome" && "text-white")}>
              Nome esame {sortIcon("nome")}
            </button>
          </span>
          {columns.map((c, i) => (
            <span
              role="columnheader"
              key={c}
              ref={colSort.rowRef(c)}
              style={colSort.rowStyle(i)}
              aria-sort={sort?.key === c ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
              className={cn(
                "flex items-center gap-0.5 rounded-lg",
                NUMERIC.includes(c) && "justify-end",
                colSort.draggingId === c && "bg-surface-2 ring-2 ring-neon-yellow",
              )}
            >
              <button
                type="button"
                aria-label={`Sposta la colonna ${COLUMN_LABEL[c]}: trascina o usa le frecce ← →`}
                {...colSort.handleProps(i)}
                className="grid h-6 w-4 shrink-0 cursor-grab touch-none place-items-center rounded text-muted/70 hover:text-white active:cursor-grabbing"
              >
                <GripVertical className="size-3" />
              </button>
              <button type="button" onClick={() => toggle(c)} className={cn("inline-flex items-center gap-1 truncate hover:text-white", sort?.key === c && "text-white")}>
                {COLUMN_LABEL[c]} {sortIcon(c)}
              </button>
            </span>
          ))}
        </div>

        <div role="rowgroup" className="divide-y divide-line">
          {rows.map((e, i) => {
            const dragging = rowSort.draggingId === e.id;
            return (
              <div
                role="row"
                key={e.id}
                ref={rowSort.rowRef(e.id)}
                style={rowSort.rowStyle(i)}
                className={cn("flex items-start gap-1 bg-black px-4 py-3", GRID, dragging && "rounded-2xl bg-surface-2 shadow-2xl ring-2 ring-neon-yellow")}
              >
                {personal && (
                  <span role="cell" className="-ml-2 -my-1.5 shrink-0 sm:my-0">
                    <button
                      type="button"
                      aria-label={`Sposta ${e.name} (posizione ${i + 1} di ${rows.length}): trascina o usa le frecce`}
                      {...rowSort.handleProps(i)}
                      className="grid h-10 w-7 cursor-grab touch-none place-items-center rounded-lg text-muted hover:text-white active:cursor-grabbing"
                    >
                      <GripVertical className="size-4" />
                    </button>
                  </span>
                )}
                <div className="min-w-0 flex-1 sm:contents">
                  <div role="cell" className="flex min-w-0 items-center gap-2.5 sm:min-h-10">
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
                  {/* Telefono: dettagli su una seconda riga, nello stesso ordine delle colonne */}
                  {columns.length > 0 && (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 pl-5 text-xs text-muted sm:contents">
                      {columns.map((c) => (
                        <Cell key={c} column={c} exam={e} onStatus={(s) => change(e, s)} />
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div role="row" className={cn("flex flex-wrap justify-between gap-x-3 border-t border-line bg-surface px-4 py-2.5 text-xs font-bold", GRID)}>
          {personal && <span role="cell" className="hidden sm:block" />}
          <span role="cell">
            {rows.length} esami
            {columns.includes("cfu") && <span className="sm:hidden"> · {totalCfu} CFU</span>}
          </span>
          <span className="contents sm:hidden">
            <span role="cell" className="tabular-nums">
              {totalLessons} lezioni · {formatVideo(totalSec)}
            </span>
          </span>
          {columns.map((c) => (
            <span role="cell" key={c} className="hidden tabular-nums sm:block sm:text-right">
              {c === "lezioni" ? `${totalLessons} lezioni` : c === "ore" ? formatVideo(totalSec) : c === "cfu" ? `${totalCfu} CFU` : ""}
            </span>
          ))}
        </div>
      </div>
      {panelOpen && <ColumnsDialog columns={columns} onChange={saveColumns} onClose={() => setPanelOpen(false)} />}
      {dialog}
    </div>
  );
}

function Cell({ column, exam: e, onStatus }: { column: ExamColumn; exam: ViewExam; onStatus: (s: ExamStatus) => void }) {
  switch (column) {
    case "anno":
      return (
        <span role="cell" className="sm:text-sm sm:text-ink">
          {e.year ? `${e.year}° anno` : <span aria-label="Anno non indicato">—</span>}
        </span>
      );
    case "cfu":
      return (
        <span role="cell" className="tabular-nums sm:text-right sm:text-sm sm:text-ink">
          {e.cfu}
          <span className="sm:hidden"> CFU</span>
        </span>
      );
    case "stato":
      return (
        <span role="cell">
          <StatusSelect exam={e} onChange={onStatus} />
        </span>
      );
    case "lezioni":
      return (
        <span role="cell" className="tabular-nums sm:text-right sm:text-sm sm:text-ink">
          {e.lessonCount}
          <span className="sm:hidden">{e.lessonCount === 1 ? " lezione" : " lezioni"}</span>
        </span>
      );
    case "ore":
      return (
        <span role="cell" className={cn("tabular-nums sm:text-right sm:text-sm sm:text-ink", e.videoSec === 0 && "max-sm:hidden")}>
          {formatVideo(e.videoSec)}
          <span className="sm:hidden"> di video</span>
        </span>
      );
  }
}

/** Pannello per spostare (maniglia o frecce) e mostrare/nascondere le colonne; si salva a ogni modifica */
function ColumnsDialog({ columns, onChange, onClose }: { columns: ExamColumn[]; onChange: (c: ExamColumn[]) => void; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [panel, setPanel] = useState(() => columnPanelOrder(columns));
  useEffect(() => {
    ref.current?.showModal();
  }, []);

  function update(next: typeof panel) {
    setPanel(next);
    onChange(next.filter((p) => p.shown).map((p) => p.key));
  }
  const sortable = useSortable({ items: panel, getId: (p) => p.key, onReorder: update });

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="colonne-titolo"
      className="m-auto w-[min(24rem,calc(100vw-2rem))] rounded-[var(--radius-card)] border border-line bg-surface p-5 text-ink backdrop:bg-black/70"
    >
      <h2 id="colonne-titolo" className="text-lg font-extrabold">
        Colonne
      </h2>
      <p className="mt-1 text-xs text-muted">Trascina ⋮⋮ per cambiare l&apos;ordine, usa l&apos;interruttore per mostrarle o nasconderle.</p>
      <ul className="mt-4 divide-y divide-line rounded-2xl border border-line" aria-label="Colonne della lista">
        <li className="flex h-12 items-center gap-3 px-3 text-sm font-semibold text-muted">
          <span className="w-7" />
          <span className="flex-1">Nome esame</span>
          <span className="text-xs">sempre prima</span>
        </li>
        {panel.map((p, i) => (
          <li
            key={p.key}
            ref={sortable.rowRef(p.key)}
            style={sortable.rowStyle(i)}
            className={cn("flex h-12 items-center gap-3 bg-surface px-3 last:rounded-b-2xl", sortable.draggingId === p.key && "rounded-2xl bg-surface-2 shadow-2xl ring-2 ring-neon-yellow")}
          >
            <button
              type="button"
              aria-label={`Sposta ${COLUMN_LABEL[p.key]} (posizione ${i + 1} di ${panel.length}): trascina o usa le frecce`}
              {...sortable.handleProps(i)}
              className="-ml-1 grid h-10 w-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-muted hover:text-white active:cursor-grabbing"
            >
              <GripVertical className="size-4" />
            </button>
            <span className={cn("flex-1 text-sm font-semibold", !p.shown && "text-muted")}>{COLUMN_LABEL[p.key]}</span>
            <button
              type="button"
              role="switch"
              aria-checked={p.shown}
              aria-label={`Mostra ${COLUMN_LABEL[p.key]}`}
              onClick={() => update(panel.map((x) => (x.key === p.key ? { ...x, shown: !x.shown } : x)))}
              className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", p.shown ? "bg-neon-green" : "bg-surface-2 ring-1 ring-line")}
            >
              <span className={cn("absolute top-0.5 size-5 rounded-full transition-all", p.shown ? "left-[1.375rem] bg-black" : "left-0.5 bg-muted")} />
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex gap-2">
        <Button type="button" className="h-11 flex-1" onClick={() => ref.current?.close()}>
          Fatto
        </Button>
        <Button type="button" variant="outline" className="h-11" onClick={() => update(columnPanelOrder(DEFAULT_EXAM_COLUMNS))}>
          Ripristina
        </Button>
      </div>
    </dialog>
  );
}
