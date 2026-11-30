import type { Metadata } from "next";
import { signIn } from "../actions";
import { AuthForm } from "../auth-form";

export const metadata: Metadata = { title: "Accedi" };

export default async function LoginPage({ searchParams }: PageProps<"/accedi">) {
  const { errore } = await searchParams;
  return (
    <>
      <h1 className="mb-8 text-4xl font-extrabold uppercase leading-[0.95] tracking-tight lg:text-5xl">
        Organizza i tuoi studi in un unico posto
      </h1>
      <AuthForm
        mode="login"
        action={signIn}
        initialError={errore === "link" ? "Il link non è valido o è scaduto. Accedi o registrati di nuovo." : undefined}
      />
    </>
  );
}
