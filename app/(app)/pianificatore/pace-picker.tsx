"use client";

import { useState } from "react";
import { Stepper } from "@/components/forms/stepper";
import { cn } from "@/lib/cn";
import type { Pace } from "@/lib/core/planner";
import { formatMinutes } from "@/lib/core/time";

const MODES = [
  { mode: "auto", label: "Automatico" },
  { mode: "lezioni", label: "Lezioni al giorno" },
  { mode: "ore", label: "Ore al giorno" },
] as const;

/** Scelta del ritmo di un esame nel piano: automatico, N lezioni o N ore al giorno */
export function PacePicker({ initial, onNeon, onModeChange }: { initial?: Pace; onNeon?: boolean; onModeChange?: (mode: Pace["mode"]) => void }) {
  const [mode, setMode] = useState<Pace["mode"]>(initial?.mode ?? "auto");
  const [count, setCount] = useState(initial?.mode === "lezioni" ? initial.count : 1);
  const [minutes, setMinutes] = useState(initial?.mode === "ore" ? initial.minutes : 120);

  return (
    <div className="space-y-2">
      <span className="block text-sm font-semibold">Ritmo</span>
      <input type="hidden" name="pace_mode" value={mode} />
      <input type="hidden" name="pace_value" value={mode === "lezioni" ? count : mode === "ore" ? minutes : ""} />
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Ritmo">
        {MODES.map((m) => (
          <button
            key={m.mode}
            type="button"
            role="radio"
            aria-checked={mode === m.mode}
            onClick={() => {
              setMode(m.mode);
              onModeChange?.(m.mode);
            }}
            className={cn(
              "h-9 rounded-full px-3 text-xs font-bold transition-colors",
              mode === m.mode
                ? onNeon
                  ? "bg-black text-white"
                  : "bg-white text-black"
                : onNeon
                  ? "border border-black/30 hover:bg-black/10"
                  : "border border-line hover:bg-surface-2",
            )}
          >
            {m.label}
          </button>
        ))}
      </div>
      {mode === "lezioni" && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs">{count === 1 ? "Lezione intera" : "Lezioni intere"} ogni giorno di studio</span>
          <Stepper label="lezioni al giorno" value={count} onChange={setCount} min={1} max={20} step={1} dark={!onNeon} />
        </div>
      )}
      {mode === "ore" && (
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs">Tempo di studio ogni giorno</span>
          <Stepper label="tempo al giorno" value={minutes} onChange={setMinutes} min={15} max={720} step={15} dark={!onNeon} format={(n) => formatMinutes(n)} />
        </div>
      )}
      <p className={cn("text-xs", onNeon ? "opacity-70" : "text-muted")}>
        {mode === "auto"
          ? "Usa le ore di disponibilità delle Impostazioni, divise tra gli esami automatici."
          : "Vale nei giorni in cui studi (non nei giorni di riposo o liberi), anche oltre la disponibilità. La durata di ogni lezione la calcola l'app."}
      </p>
    </div>
  );
}

/** "2 lezioni al giorno", "1h 30m al giorno", null se automatico */
export function paceLabel(p: Pace): string | null {
  if (p.mode === "lezioni") return p.count === 1 ? "1 lezione al giorno" : `${p.count} lezioni al giorno`;
  if (p.mode === "ore") return `${formatMinutes(p.minutes)} al giorno`;
  return null;
}
