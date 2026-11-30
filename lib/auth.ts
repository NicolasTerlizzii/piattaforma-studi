import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/** Utente corrente verificato (JWT controllato da Supabase). Reindirizza al login se assente. */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) redirect("/accedi");
  return { supabase, userId, email: (data.claims.email as string | undefined) ?? null };
});

/** Profilo dell'utente corrente (impostazioni, nome, onboarding) */
export const getProfile = cache(async () => {
  const { supabase, userId } = await requireUser();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();
  if (error || !profile) throw new Error("Profilo non trovato");
  return profile;
});
