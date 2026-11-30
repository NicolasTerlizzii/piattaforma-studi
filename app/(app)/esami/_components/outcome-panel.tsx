"use client";

import { useActionState, useState, useTransition } from "react";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, inputClass } from "@/components/ui/field";
import { ChoiceGroup } from "@/components/forms/stepper";
import { formatShortDate } from "@/lib/core/dates";
import { recordOutcome, undoOutcome } from "../actions";
import { FormMessage } from "./form-message";

export function OutcomePanel({
  examId,
  kind,
  passed,
  grade,
  honors,
  passedOn,
  defaultDate,
}: {
  examId: string;
  kind: "esame" | "idoneita";
  passed: boolean;
  grade: number | null;
  honors: boolean;
  passedOn: string | null;
  defaultDate: string;
}) {
  const [state, action, pending] = useActionState(recordOutcome.bind(null, examId, kind), undefined);
  const [result, setResult] = useState<"superato" | "non_superato">("superato");
  const [g, setG] = useState(grade ?? 27);
  const [undoing, start] = useTransition();

  if (passed) {
    return (
      <div className="space-y-4">
        <Card tone="green" className="text-center">
          <p className="text-sm font-bold">{kind === "idoneita" ? "Idoneità conseguita" : "Esame superato"}</p>
          {kind === "esame" && (
            <p className="mt-1 text-6xl font-extrabold">
              {grade}
              {honors && <span className="text-3xl"> e lode</span>}
            </p>
          )}
          {passedOn && <p className="mt-1 text-sm font-semibold opacity-70">il {formatShortDate(passedOn)}</p>}
        </Card>
        <Button variant="outline" disabled={undoing} onClick={() => start(() => undoOutcome(examId))}>
          <RotateCcw className="size-4" /> Annulla esito
        </Button>
        <FormMessage state={state} />
      </div>
    );
  }

  return (
    <Card tone="outline">
      <form action={action} className="space-y-4">
        <input type="hidden" name="result" value={result} />
        {kind === "esame" && (
          <ChoiceGroup
            label="Esito"
            options={["superato", "non_superato"] as const}
            value={result}
            onChange={setResult}
            format={(r) => (r === "superato" ? "Superato" : "Non superato")}
          />
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Data">
            <Input name="date" type="date" defaultValue={defaultDate} required />
          </Field>
          {kind === "esame" && result === "superato" && (
            <Field label="Voto">
              <select name="grade" value={g} onChange={(e) => setG(Number(e.target.value))} className={inputClass}>
                {Array.from({ length: 13 }, (_, i) => 30 - i).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {kind === "esame" && result === "superato" && g === 30 && (
          <label className="flex items-center gap-3 text-sm font-semibold">
            <input type="checkbox" name="honors" className="size-5 accent-neon-green" /> Con lode
          </label>
        )}
        <FormMessage state={state} />
        <Button type="submit" disabled={pending}>
          {kind === "idoneita" ? "Segna come conseguita" : "Registra esito"}
        </Button>
      </form>
    </Card>
  );
}
