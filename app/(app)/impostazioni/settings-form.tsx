"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { ChoiceGroup, Stepper } from "@/components/forms/stepper";
import { WEEKDAYS } from "@/lib/core/settings";
import { formatMinutes } from "@/lib/core/time";
import { FormMessage } from "../esami/_components/form-message";
import { updateSettings } from "./actions";

const SPEEDS = [1, 1.25, 1.5, 1.75, 2];
const COEFFICIENTS = [1, 1.25, 1.5, 2, 2.5];
export const HALF_HOURS = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
const fmtX = (n: number) => `${String(n).replace(".", ",")}x`;

export type SettingsValues = {
  displayName: string;
  totalCfu: number;
  availability: number[];
  /** orario d'inizio per giorno, "HH:MM" */
  startTimes: string[];
  speed: number;
  coefficient: number;
  reviewDays: number;
  lessonMinutes: number;
  newCardsPerDay: number;
  pomodoro: { work: number; short: number; long: number; every: number };
};

export function SettingsForm({ initial }: { initial: SettingsValues }) {
  const [state, action, pending] = useActionState(updateSettings, undefined);
  const [v, setV] = useState(initial);
  const set = <K extends keyof SettingsValues>(k: K, val: SettingsValues[K]) => setV((s) => ({ ...s, [k]: val }));
  const weekly = v.availability.reduce((a, b) => a + b, 0);

  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="totalCfu" value={v.totalCfu} />
      {v.availability.map((m, i) => (
        <input key={i} type="hidden" name={`availability_${i}`} value={m} />
      ))}
      {v.startTimes.map((t, i) => (
        <input key={`s${i}`} type="hidden" name={`start_${i}`} value={t} />
      ))}
      <input type="hidden" name="defaultSpeed" value={v.speed} />
      <input type="hidden" name="defaultCoefficient" value={v.coefficient} />
      <input type="hidden" name="reviewDays" value={v.reviewDays} />
      <input type="hidden" name="defaultLessonMinutes" value={v.lessonMinutes} />
      <input type="hidden" name="flashcardsNewPerDay" value={v.newCardsPerDay} />
      <input type="hidden" name="pomodoroWork" value={v.pomodoro.work} />
      <input type="hidden" name="pomodoroShortBreak" value={v.pomodoro.short} />
      <input type="hidden" name="pomodoroLongBreak" value={v.pomodoro.long} />
      <input type="hidden" name="pomodoroLongEvery" value={v.pomodoro.every} />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card tone="outline" className="space-y-4">
          <CardTitle>Profilo</CardTitle>
          <Field label="Nome">
            <Input name="displayName" value={v.displayName} onChange={(e) => set("displayName", e.target.value)} maxLength={60} required />
          </Field>
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">CFU totali</span>
            <Stepper label="CFU totali" value={v.totalCfu} onChange={(n) => set("totalCfu", n)} min={1} max={600} step={1} />
          </div>
        </Card>

        <Card tone="outline" className="divide-y divide-line p-0">
          <div className="flex items-center justify-between px-5 py-4">
            <CardTitle>Disponibilità</CardTitle>
            <span className="text-sm font-bold">{formatMinutes(weekly)}/sett.</span>
          </div>
          {WEEKDAYS.map((day, i) => (
            <div key={day} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-5 py-2.5">
              <div className="flex items-center gap-2">
                <span className="w-20 text-sm font-semibold">{day}</span>
                {v.availability[i] > 0 && (
                  <label className="flex items-center gap-1 text-xs text-muted">
                    dalle
                    <select
                      aria-label={`Ora d'inizio di ${day}`}
                      value={v.startTimes[i]}
                      onChange={(e) => set("startTimes", v.startTimes.map((t, j) => (j === i ? e.target.value : t)))}
                      className="h-8 rounded-full border border-line bg-surface px-2 text-xs font-bold text-white"
                    >
                      {HALF_HOURS.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
              <Stepper
                label={`ore di ${day}`}
                value={v.availability[i]}
                onChange={(n) => set("availability", v.availability.map((m, j) => (j === i ? n : m)))}
                min={0}
                max={720}
                step={30}
                format={(n) => (n === 0 ? "riposo" : formatMinutes(n))}
              />
            </div>
          ))}
        </Card>

        <Card tone="outline" className="space-y-4">
          <CardTitle>Videolezioni</CardTitle>
          <div className="space-y-2">
            <p className="text-sm font-semibold">Velocità predefinita</p>
            <ChoiceGroup label="Velocità" options={SPEEDS} value={v.speed} onChange={(n) => set("speed", n)} format={fmtX} />
          </div>
          <div className="space-y-2">
            <p className="text-sm font-semibold">Coefficiente predefinito</p>
            <ChoiceGroup label="Coefficiente" options={COEFFICIENTS} value={v.coefficient} onChange={(n) => set("coefficient", n)} format={fmtX} />
          </div>
          <p className="text-xs text-muted">Valgono per i nuovi esami: quelli esistenti si cambiano dalla loro pagina.</p>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Giorni di ripasso</p>
              <p className="text-xs text-muted">Per i nuovi esami nel piano</p>
            </div>
            <Stepper label="giorni di ripasso" value={v.reviewDays} onChange={(n) => set("reviewDays", n)} min={0} max={30} step={1} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Durata stimata</p>
              <p className="text-xs text-muted">Per le lezioni senza durata</p>
            </div>
            <Stepper label="durata stimata" value={v.lessonMinutes} onChange={(n) => set("lessonMinutes", n)} min={5} max={600} step={5} format={(n) => formatMinutes(n)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold">Nuove flashcard</p>
              <p className="text-xs text-muted">Carte nuove al giorno nel ripasso</p>
            </div>
            <Stepper label="nuove flashcard al giorno" value={v.newCardsPerDay} onChange={(n) => set("newCardsPerDay", n)} min={0} max={200} step={5} />
          </div>
        </Card>

        <Card tone="outline" className="divide-y divide-line p-0">
          <div className="px-5 py-4">
            <CardTitle>Pomodoro</CardTitle>
          </div>
          {(
            [
              ["work", "Studio", 5, 120, 5],
              ["short", "Pausa breve", 1, 30, 1],
              ["long", "Pausa lunga", 5, 60, 5],
              ["every", "Pausa lunga ogni", 1, 12, 1],
            ] as const
          ).map(([key, label, min, max, stepBy]) => (
            <div key={key} className="flex items-center justify-between px-5 py-2.5">
              <span className="text-sm font-semibold">{label}</span>
              <Stepper
                label={label}
                value={v.pomodoro[key]}
                onChange={(n) => set("pomodoro", { ...v.pomodoro, [key]: n })}
                min={min}
                max={max}
                step={stepBy}
                format={(n) => (key === "every" ? `${n} pom.` : `${n} min`)}
              />
            </div>
          ))}
        </Card>
      </div>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvo…" : "Salva impostazioni"}
      </Button>
    </form>
  );
}
