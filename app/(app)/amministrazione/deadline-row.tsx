"use client";

import Link from "next/link";
import { useRef, useState, useTransition } from "react";
import { Check, ExternalLink, FileText, Paperclip, Pencil } from "lucide-react";
import { cn } from "@/lib/cn";
import { createClient } from "@/lib/supabase/client";
import { CATEGORY_LABEL, formatEuro, type DeadlineCategory, type DeadlineLevel } from "@/lib/core/deadlines";
import { formatShortDate, relativeDays } from "@/lib/core/dates";
import { setAttachment, setDeadlineCompleted, setDeadlineInCalendar } from "./actions";
import { CalendarToggle } from "@/components/ui/calendar-toggle";

export type DeadlineRowData = {
  id: string;
  title: string;
  category: DeadlineCategory;
  amount: number | null;
  due_date: string;
  completed_on: string | null;
  attachment_path: string | null;
  payment_url: string | null;
  note: string | null;
  in_calendar: boolean;
  level: DeadlineLevel;
  days: number;
};

const DOT: Record<DeadlineLevel, string> = {
  ok: "bg-neon-green",
  vicina: "bg-neon-yellow",
  urgente: "bg-neon-pink",
  scaduta: "bg-white/30 ring-2 ring-white",
  completata: "bg-surface-2",
};

export function DeadlineRow({ d, userId }: { d: DeadlineRowData; userId: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const done = Boolean(d.completed_on);

  async function upload(file: File) {
    setError(null);
    if (file.size > 10 * 1024 * 1024) return setError("File troppo grande (max 10 MB).");
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80) || "ricevuta";
    const path = `${userId}/${d.id}/${Date.now()}-${safe}`;
    const { error: upErr } = await createClient().storage.from("allegati").upload(path, file, { contentType: file.type, upsert: false });
    if (upErr) return setError("Caricamento non riuscito: sono ammessi PDF e immagini.");
    start(async () => {
      const res = await setAttachment(d.id, path);
      if (res?.error) setError(res.error);
    });
  }

  return (
    <li className={cn("rounded-3xl border border-line p-4", pending && "opacity-60")}>
      <div className="flex items-start gap-3">
        <span className={cn("mt-1.5 size-3 shrink-0 rounded-full", DOT[d.level])} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className={cn("font-semibold", done && "line-through opacity-60")}>{d.title}</p>
          <p className="text-xs text-muted">
            {CATEGORY_LABEL[d.category]}
            {d.amount !== null ? ` · ${formatEuro(d.amount)}` : ""} · {formatShortDate(d.due_date)}
            {done ? ` · fatta il ${formatShortDate(d.completed_on!)}` : ` · ${d.days < 0 ? `scaduta ${relativeDays(d.days)}` : relativeDays(d.days)}`}
          </p>
          {d.note && <p className="mt-1 text-xs text-muted">{d.note}</p>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => start(() => setDeadlineCompleted(d.id, !done))}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-bold",
                done ? "border border-line hover:bg-surface-2" : "bg-white text-black hover:bg-white/85",
              )}
            >
              <Check className="size-3.5" /> {done ? "Segna da fare" : d.category === "tassa" ? "Pagata" : "Fatta"}
            </button>
            {d.payment_url && !done && (
              <a href={d.payment_url} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold hover:bg-surface-2">
                <ExternalLink className="size-3.5" /> Paga
              </a>
            )}
            {d.attachment_path ? (
              <a href={`/amministrazione/${d.id}/ricevuta`} target="_blank" className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold hover:bg-surface-2">
                <FileText className="size-3.5" /> Ricevuta
              </a>
            ) : (
              <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line px-3 text-xs font-bold hover:bg-surface-2">
                <Paperclip className="size-3.5" /> Allega ricevuta
              </button>
            )}
            {!done && <CalendarToggle on={d.in_calendar} label={d.title} onChange={(next) => setDeadlineInCalendar(d.id, next)} />}
            <Link href={`/amministrazione/${d.id}`} aria-label={`Modifica ${d.title}`} className="grid size-8 place-items-center rounded-full border border-line hover:bg-surface-2">
              <Pencil className="size-3.5" />
            </Link>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
              e.target.value = "";
            }}
          />
          {error && <p className="mt-2 text-xs font-semibold text-neon-pink">{error}</p>}
        </div>
      </div>
    </li>
  );
}
