"use client";

import { useActionState, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FormError, Input } from "@/components/ui/field";
import { ThinProgress } from "@/components/ui/progress-track";
import { ChoiceGroup, Stepper } from "@/components/forms/stepper";
import { WEEKDAYS } from "@/lib/core/settings";
import { formatMinutes } from "@/lib/core/time";
import { completeOnboarding } from "./actions";

const STEPS = ["Tu", "Disponibilità", "Studio", "Pomodoro"] as const;
const SPEEDS: number[] = [1, 1.25, 1.5, 1.75, 2];
const COEFFICIENTS: number[] = [1, 1.25, 1.5, 2, 2.5];
const fmtX = (n: number) => `${String(n).replace(".", ",")}x`;

export function OnboardingForm({ initialName }: { initialName: string }) {
  const [state, formAction, pending] = useActionState(completeOnboarding, undefined);
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName);
  const [totalCfu, setTotalCfu] = useState(180);
  const [availability, setAvailability] = useState([120, 120, 120, 120, 120, 180, 0]);
  const [speed, setSpeed] = useState<number>(1.5);
  const [coefficient, setCoefficient] = useState<number>(1.5);
  const [reviewDays, setReviewDays] = useState(5);
  const [pomodoro, setPomodoro] = useState({ work: 25, short: 5, long: 15, every: 4 });

  const weekly = availability.reduce((a, b) => a + b, 0);
  const isLast = step === STEPS.length - 1;
  const canContinue = step !== 0 || name.trim().length > 0;

  return (
    <form action={formAction} className="space-y-6">
      {/* Valori inviati alla fine */}
      <input type="hidden" name="displayName" value={name} />
      <input type="hidden" name="totalCfu" value={totalCfu} />
      {availability.map((m, i) => (
        <input key={i} type="hidden" name={`availability_${i}`} value={m} />
      ))}
      <input type="hidden" name="defaultSpeed" value={speed} />
      <input type="hidden" name="defaultCoefficient" value={coefficient} />
      <input type="hidden" name="reviewDays" value={reviewDays} />
      <input type="hidden" name="pomodoroWork" value={pomodoro.work} />
      <input type="hidden" name="pomodoroShortBreak" value={pomodoro.short} />
      <input type="hidden" name="pomodoroLongBreak" value={pomodoro.long} />
      <input type="hidden" name="pomodoroLongEvery" value={pomodoro.every} />

      <div>
        <p className="mb-2 text-sm text-muted">
          Passo {step + 1} di {STEPS.length} · {STEPS[step]}
        </p>
        <ThinProgress value={(step + 1) / STEPS.length} />
      </div>

      {step === 0 && (
        <div className="space-y-5">
          <h2 className="text-3xl font-extrabold tracking-tight">Partiamo da te</h2>
          <Field label="Come vuoi essere chiamato?">
            <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus />
          </Field>
          <Card tone="yellow" className="space-y-3">
            <p className="font-bold">CFU totali del corso di laurea</p>
            <ChoiceGroup label="CFU totali" options={[180, 120, 300]} value={totalCfu} onChange={setTotalCfu} />
            <Stepper label="CFU totali" value={totalCfu} onChange={setTotalCfu} min={1} max={600} step={1} dark={false} />
          </Card>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-5">
          <div>
            <h2 className="text-3xl font-extrabold tracking-tight">Quanto puoi studiare?</h2>
            <p className="mt-1 text-sm text-muted">Il pianificatore userà queste ore. Potrai segnare giorni di eccezione in seguito.</p>
          </div>
          <Card tone="outline" className="divide-y divide-line p-0">
            {WEEKDAYS.map((day, i) => (
              <div key={day} className="flex items-center justify-between px-5 py-3">
                <span className="font-semibold">{day}</span>
                <Stepper
                  label={`ore di ${day}`}
                  value={availability[i]}
                  onChange={(v) => setAvailability((a) => a.map((m, j) => (j === i ? v : m)))}
                  min={0}
                  max={720}
                  step={30}
                  format={(v) => (v === 0 ? "riposo" : formatMinutes(v))}
                />
              </div>
            ))}
          </Card>
          <Card tone="green" className="flex items-center justify-between">
            <span className="font-bold">Totale settimanale</span>
            <span className="text-2xl font-extrabold">{formatMinutes(weekly)}</span>
          </Card>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <h2 className="text-3xl font-extrabold tracking-tight">Come studi le videolezioni?</h2>
          <Card tone="blue" className="space-y-3">
            <p className="font-bold">A che velocità guardi i video?</p>
            <ChoiceGroup label="Velocità" options={SPEEDS} value={speed} onChange={setSpeed} format={fmtX} />
          </Card>
          <Card tone="pink" className="space-y-3">
            <p className="font-bold">Coefficiente di studio</p>
            <p className="text-sm">
              Quanto tempo ti serve davvero per ogni minuto di video, contando appunti e pause. Con {fmtX(coefficient)}, un&apos;ora di
              video vale {formatMinutes(60 * coefficient)} di studio.
            </p>
            <ChoiceGroup label="Coefficiente" options={COEFFICIENTS} value={coefficient} onChange={setCoefficient} format={fmtX} />
          </Card>
          <Card tone="outline" className="flex items-center justify-between gap-4">
            <div>
              <p className="font-bold">Giorni di ripasso finale</p>
              <p className="text-sm text-muted">Prima di ogni esame, senza nuove lezioni</p>
            </div>
            <Stepper label="giorni di ripasso" value={reviewDays} onChange={setReviewDays} min={0} max={30} step={1} />
          </Card>
          <p className="text-xs text-muted">Valori di partenza: potrai cambiarli per ogni singolo esame.</p>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-5">
          <h2 className="text-3xl font-extrabold tracking-tight">Il tuo pomodoro</h2>
          <Card tone="outline" className="divide-y divide-line p-0">
            {(
              [
                ["work", "Studio", 5, 120, 5],
                ["short", "Pausa breve", 1, 30, 1],
                ["long", "Pausa lunga", 5, 60, 5],
              ] as const
            ).map(([key, label, min, max, stepBy]) => (
              <div key={key} className="flex items-center justify-between px-5 py-3">
                <span className="font-semibold">{label}</span>
                <Stepper
                  label={label}
                  value={pomodoro[key]}
                  onChange={(v) => setPomodoro((p) => ({ ...p, [key]: v }))}
                  min={min}
                  max={max}
                  step={stepBy}
                  format={(v) => `${v} min`}
                />
              </div>
            ))}
            <div className="flex items-center justify-between px-5 py-3">
              <span className="font-semibold">Pausa lunga ogni</span>
              <Stepper
                label="pomodori prima della pausa lunga"
                value={pomodoro.every}
                onChange={(v) => setPomodoro((p) => ({ ...p, every: v }))}
                min={1}
                max={12}
                step={1}
                format={(v) => `${v} pom.`}
              />
            </div>
          </Card>
        </div>
      )}

      <FormError message={state?.error} />

      <div className="flex gap-3">
        {step > 0 && (
          <Button type="button" variant="outline" onClick={() => setStep((s) => s - 1)} aria-label="Indietro" className="w-12 px-0">
            <ArrowLeft className="size-5 shrink-0" />
          </Button>
        )}
        {isLast ? (
          // key diverse: React non deve riusare il pulsante "Avanti" come submit
          // (altrimenti il clic che porta all'ultimo passo invia subito il modulo)
          <Button key="submit" type="submit" disabled={pending} className="flex-1">
            {pending ? "Salvo…" : "Inizia!"}
          </Button>
        ) : (
          <Button key="next" type="button" disabled={!canContinue} onClick={() => setStep((s) => s + 1)} className="flex-1">
            Avanti <ArrowRight className="size-4" />
          </Button>
        )}
      </div>
    </form>
  );
}
