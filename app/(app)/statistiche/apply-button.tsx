"use client";

import { useTransition } from "react";
import { applyCoefficient } from "./actions";

export function ApplyCoefficient({ examId, value }: { examId: string; value: number }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(() => applyCoefficient(examId, value))}
      className="h-8 rounded-full bg-white px-3 text-xs font-bold text-black hover:bg-white/85 disabled:opacity-50"
    >
      {pending ? "Applico…" : "Usa questo"}
    </button>
  );
}
