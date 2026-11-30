"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FormError, Input } from "@/components/ui/field";
import type { AuthState } from "./actions";

export function AuthForm({
  mode,
  action,
  initialError,
}: {
  mode: "login" | "signup";
  action: (state: AuthState, formData: FormData) => Promise<AuthState>;
  initialError?: string;
}) {
  const [state, formAction, pending] = useActionState(action, initialError ? { error: initialError } : undefined);
  const isSignup = mode === "signup";

  if (state?.info) {
    return (
      <div className="space-y-5">
        <p className="rounded-[var(--radius-card)] bg-neon-green p-5 text-sm font-semibold text-black">{state.info}</p>
        <Link href="/accedi" className="block text-center text-sm font-semibold underline underline-offset-4">
          Torna all&apos;accesso
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-4">
      {isSignup && (
        <Field label="Nome">
          <Input name="name" autoComplete="given-name" required placeholder="Come ti chiami?" />
        </Field>
      )}
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required placeholder="nome@email.it" />
      </Field>
      <Field label="Password" hint={isSignup ? "Almeno 8 caratteri" : undefined}>
        <Input
          name="password"
          type="password"
          autoComplete={isSignup ? "new-password" : "current-password"}
          minLength={isSignup ? 8 : undefined}
          required
        />
      </Field>
      <FormError message={state?.error} />
      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Un attimo…" : isSignup ? "Crea account" : "Inizia!"}
      </Button>
      <p className="text-center text-sm text-muted">
        {isSignup ? "Hai già un account? " : "Non hai un account? "}
        <Link href={isSignup ? "/accedi" : "/registrati"} className="font-semibold text-white underline underline-offset-4">
          {isSignup ? "Accedi" : "Registrati"}
        </Link>
      </p>
    </form>
  );
}
