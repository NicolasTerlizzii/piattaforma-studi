"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FormError, Input, inputClass } from "@/components/ui/field";
import { ChoiceGroup } from "@/components/forms/stepper";
import { cn } from "@/lib/cn";
import { NEON_BG, NEON_COLORS, NEON_LABEL, type NeonColor } from "@/lib/colors";
import type { FormState } from "../actions";

export type ExamFormValues = {
  name: string;
  code: string | null;
  cfu: number | null;
  year: number | null;
  semester: number | null;
  kind: "esame" | "idoneita";
  optional: boolean;
  color: NeonColor;
  speed: number;
  coefficient: number;
};

const SPEEDS = [1, 1.25, 1.5, 1.75, 2];
const COEFFICIENTS = [1, 1.25, 1.5, 2, 2.5];
const fmtX = (n: number) => `${String(n).replace(".", ",")}x`;

export function ExamForm({
  action,
  initial,
  submitLabel,
}: {
  action: (state: FormState, f: FormData) => Promise<FormState>;
  initial: ExamFormValues;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [color, setColor] = useState<NeonColor>(initial.color);
  const [kind, setKind] = useState(initial.kind);
  const [speed, setSpeed] = useState(initial.speed);
  const [coefficient, setCoefficient] = useState(initial.coefficient);

  return (
    <form action={formAction} className="max-w-2xl space-y-5">
      <input type="hidden" name="color" value={color} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="speed" value={speed} />
      <input type="hidden" name="coefficient" value={coefficient} />

      <Field label="Nome">
        <Input name="name" defaultValue={initial.name} required maxLength={200} placeholder="Es. Diritto commerciale" />
      </Field>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="CFU">
          <Input name="cfu" type="number" inputMode="numeric" min={1} max={60} defaultValue={initial.cfu ?? ""} required />
        </Field>
        <Field label="Codice">
          <Input name="code" defaultValue={initial.code ?? ""} maxLength={30} placeholder="Facoltativo" />
        </Field>
        <Field label="Anno">
          <select name="year" defaultValue={initial.year ?? ""} className={inputClass}>
            <option value="">—</option>
            {[1, 2, 3, 4, 5].map((y) => (
              <option key={y} value={y}>
                {y}° anno
              </option>
            ))}
          </select>
        </Field>
        <Field label="Semestre">
          <select name="semester" defaultValue={initial.semester ?? ""} className={inputClass}>
            <option value="">—</option>
            <option value="1">1°</option>
            <option value="2">2°</option>
            <option value="3">Annuale</option>
          </select>
        </Field>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">Colore</legend>
        <div className="flex gap-3" role="radiogroup" aria-label="Colore">
          {NEON_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={NEON_LABEL[c]}
              onClick={() => setColor(c)}
              className={cn("size-11 rounded-full transition-transform", NEON_BG[c], color === c ? "ring-4 ring-white ring-offset-2 ring-offset-black" : "opacity-70 hover:opacity-100")}
            />
          ))}
        </div>
      </fieldset>

      <Card tone="outline" className="space-y-4">
        <div>
          <p className="mb-2 text-sm font-semibold">Tipo</p>
          <ChoiceGroup
            label="Tipo"
            options={["esame", "idoneita"] as const}
            value={kind}
            onChange={setKind}
            format={(k) => (k === "esame" ? "Esame con voto" : "Idoneità")}
          />
          {kind === "idoneita" && <p className="mt-2 text-xs text-muted">Conta per i CFU ma non per la media.</p>}
        </div>
        <label className="flex items-center gap-3 text-sm font-semibold">
          <input type="checkbox" name="optional" defaultChecked={initial.optional} className="size-5 accent-neon-pink" />
          Esame facoltativo / a scelta
        </label>
      </Card>

      {kind === "esame" && (
        <Card tone="outline" className="space-y-4">
          <div>
            <p className="mb-2 text-sm font-semibold">Velocità dei video</p>
            <ChoiceGroup label="Velocità" options={SPEEDS} value={speed} onChange={setSpeed} format={fmtX} />
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Coefficiente di studio</p>
            <ChoiceGroup label="Coefficiente" options={COEFFICIENTS} value={coefficient} onChange={setCoefficient} format={fmtX} />
            <p className="mt-2 text-xs text-muted">Minuti di studio reale per ogni minuto di video (appunti, pause, ripasso).</p>
          </div>
        </Card>
      )}

      <FormError message={state?.error} />
      <Button type="submit" disabled={pending} className="w-full sm:w-auto">
        {pending ? "Salvo…" : submitLabel}
      </Button>
    </form>
  );
}
