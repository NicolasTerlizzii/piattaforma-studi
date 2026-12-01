"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getProfile, requireUser } from "@/lib/auth";
import { todayInZone } from "@/lib/core/dates";
import { parseDeadlineForm } from "@/lib/core/deadlines";

export type FormState = { error?: string; ok?: string } | undefined;

function refresh() {
  revalidatePath("/amministrazione");
  revalidatePath("/");
}

export async function createDeadline(_: FormState, f: FormData): Promise<FormState> {
  const parsed = parseDeadlineForm(f);
  if (!parsed.ok) return { error: parsed.error };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("deadlines").insert(parsed.value);
  if (error) return { error: "Non sono riuscito a salvare la scadenza." };
  refresh();
  return { ok: "Scadenza aggiunta." };
}

export async function updateDeadline(id: string, _: FormState, f: FormData): Promise<FormState> {
  const parsed = parseDeadlineForm(f);
  if (!parsed.ok) return { error: parsed.error };
  const { supabase } = await requireUser();
  const { error } = await supabase.from("deadlines").update(parsed.value).eq("id", id);
  if (error) return { error: "Non sono riuscito a salvare la scadenza." };
  refresh();
  redirect("/amministrazione");
}

export async function deleteDeadline(id: string) {
  const { supabase } = await requireUser();
  const { data } = await supabase.from("deadlines").select("attachment_path").eq("id", id).single();
  if (data?.attachment_path) await supabase.storage.from("allegati").remove([data.attachment_path]);
  await supabase.from("deadlines").delete().eq("id", id);
  refresh();
  redirect("/amministrazione");
}

export async function setDeadlineCompleted(id: string, done: boolean) {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  await supabase
    .from("deadlines")
    .update({ completed_on: done ? todayInZone(profile.timezone) : null })
    .eq("id", id);
  refresh();
}

/** Collega una ricevuta già caricata dal browser nello storage (cartella dell'utente) */
export async function setAttachment(id: string, path: string | null) {
  const { supabase, userId } = await requireUser();
  if (path !== null && (!path.startsWith(`${userId}/${id}/`) || path.includes(".."))) return { error: "Percorso non valido." };
  const { data: current } = await supabase.from("deadlines").select("attachment_path").eq("id", id).single();
  if (current?.attachment_path && current.attachment_path !== path) {
    await supabase.storage.from("allegati").remove([current.attachment_path]);
  }
  await supabase.from("deadlines").update({ attachment_path: path }).eq("id", id);
  refresh();
  revalidatePath(`/amministrazione/${id}`);
  return {};
}

/** Mette o toglie una scadenza dal calendario in abbonamento */
export async function setDeadlineInCalendar(id: string, on: boolean) {
  const { supabase } = await requireUser();
  await supabase.from("deadlines").update({ in_calendar: on }).eq("id", id);
  refresh();
}
