"use client";

import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input, inputClass } from "@/components/ui/field";
import { CATEGORIES, CATEGORY_LABEL, type DeadlineInput } from "@/lib/core/deadlines";
import { FormMessage } from "../esami/_components/form-message";
import type { FormState } from "./actions";

export function DeadlineForm({
  action,
  initial,
  submitLabel,
}: {
  action: (s: FormState, f: FormData) => Promise<FormState>;
  initial?: Partial<DeadlineInput>;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state]);

  return (
    <form ref={ref} action={formAction} className="space-y-3">
      <Field label="Titolo">
        <Input name="title" required maxLength={200} defaultValue={initial?.title} placeholder="Es. Seconda rata tasse" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Categoria">
          <select name="category" defaultValue={initial?.category ?? "tassa"} className={inputClass}>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABEL[c]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Scadenza">
          <Input name="due_date" type="date" required defaultValue={initial?.due_date} />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Importo (€)" hint="Facoltativo">
          <Input name="amount" inputMode="decimal" defaultValue={initial?.amount != null ? String(initial.amount).replace(".", ",") : ""} placeholder="es. 450,00" />
        </Field>
        <Field label="Link per pagare" hint="Facoltativo">
          <Input name="payment_url" type="url" defaultValue={initial?.payment_url ?? ""} placeholder="https://…" />
        </Field>
      </div>
      <Field label="Nota" hint="Facoltativa">
        <textarea name="note" rows={2} maxLength={1000} defaultValue={initial?.note ?? ""} className={`${inputClass} h-auto py-3`} />
      </Field>
      <FormMessage state={state} />
      <Button type="submit" disabled={pending}>
        {pending ? "Salvo…" : submitLabel}
      </Button>
    </form>
  );
}
