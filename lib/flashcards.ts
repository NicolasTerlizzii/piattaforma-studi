import "server-only";
import { requireUser } from "@/lib/auth";

/** URL firmati (1 ora) per le immagini delle carte, in una sola richiesta */
export async function signedImageUrls(paths: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (!unique.length) return new Map();
  const { supabase } = await requireUser();
  const { data } = await supabase.storage.from("allegati").createSignedUrls(unique, 3600);
  return new Map((data ?? []).flatMap((d) => (d.signedUrl && d.path ? [[d.path, d.signedUrl] as [string, string]] : [])));
}

/** Carte nuove già viste oggi (per il limite giornaliero): carte il cui primo ripasso è di oggi */
export async function newCardsDoneToday(startOfDayIso: string): Promise<number> {
  const { supabase } = await requireUser();
  const { data: today } = await supabase.from("flashcard_reviews").select("card_id").gte("reviewed_at", startOfDayIso);
  const ids = [...new Set((today ?? []).map((r) => r.card_id))];
  if (!ids.length) return 0;
  const { data: older } = await supabase.from("flashcard_reviews").select("card_id").in("card_id", ids).lt("reviewed_at", startOfDayIso);
  const seenBefore = new Set((older ?? []).map((r) => r.card_id));
  return ids.filter((id) => !seenBefore.has(id)).length;
}

/** Inizio della giornata (mezzanotte nel fuso dell'utente) come istante ISO */
export function startOfDayIso(today: string, timeZone: string): string {
  const noonUtc = new Date(`${today}T12:00:00Z`);
  const local = new Date(noonUtc.toLocaleString("en-US", { timeZone }));
  const offsetMs = local.getTime() - noonUtc.getTime();
  return new Date(Date.parse(`${today}T00:00:00Z`) - offsetMs).toISOString();
}
