"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; info?: string } | undefined;

const ERRORS: Record<string, string> = {
  invalid_credentials: "Email o password non corretti.",
  email_not_confirmed: "Devi prima confermare l'email: controlla la posta.",
  user_already_exists: "Esiste già un account con questa email.",
  weak_password: "La password è troppo debole: usa almeno 8 caratteri.",
  over_email_send_rate_limit: "Troppe email inviate: riprova tra qualche minuto.",
};

function message(code: string | undefined, fallback: string) {
  return (code && ERRORS[code]) || fallback;
}

export async function signIn(_: AuthState, formData: FormData): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "Inserisci email e password." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: message(error.code, "Accesso non riuscito. Riprova.") };
  redirect("/");
}

export async function signUp(_: AuthState, formData: FormData): Promise<AuthState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!name || !email || !password) return { error: "Compila tutti i campi." };
  if (password.length < 8) return { error: "La password deve avere almeno 8 caratteri." };

  const h = await headers();
  const origin = h.get("origin") ?? `https://${h.get("host")}`;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name },
      emailRedirectTo: `${origin}/auth/callback`,
    },
  });
  if (error) return { error: message(error.code, "Registrazione non riuscita. Riprova.") };

  // Se la conferma email è disattivata la sessione è già attiva
  if (data.session) redirect("/benvenuto");
  return { info: `Ti abbiamo mandato un'email a ${email}. Apri il link per attivare l'account.` };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/accedi");
}
