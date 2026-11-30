import type { FormState } from "../actions";
import { FormError } from "@/components/ui/field";

export function FormMessage({ state }: { state: FormState }) {
  if (state?.error) return <FormError message={state.error} />;
  if (state?.ok)
    return (
      <p role="status" className="rounded-2xl bg-neon-green px-4 py-3 text-sm font-semibold text-black">
        {state.ok}
      </p>
    );
  return null;
}
