import type { Metadata } from "next";
import { signUp } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Registrati" };

export default function SignupPage() {
  return (
    <>
      <h1 className="mb-8 text-4xl font-extrabold uppercase leading-[0.95] tracking-tight lg:text-5xl">
        Crea il tuo spazio di studio
      </h1>
      <AuthForm mode="signup" action={signUp} />
    </>
  );
}
