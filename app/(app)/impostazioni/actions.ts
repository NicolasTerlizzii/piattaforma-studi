"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { parseOnboarding } from "@/lib/core/settings";
import { invalidatePlans } from "@/lib/plans";
import { pushConfigured, sendPush } from "@/lib/push";

export type FormState = { error?: string; ok?: string } | undefined;

function refresh() {
  revalidatePath("/impostazioni");
  revalidatePath("/pianificatore");
  revalidatePath("/timer");
  revalidatePath("/flashcard");
  revalidatePath("/");
}

export async function updateSettings(_: FormState, f: FormData): Promise<FormState> {
  const parsed = parseOnboarding(f);
  if (!parsed.ok) return { error: parsed.error };
  const lessonMinutes = Number(f.get("defaultLessonMinutes"));
  if (!Number.isInteger(lessonMinutes) || lessonMinutes < 5 || lessonMinutes > 600) return { error: "La durata stimata deve essere tra 5 e 600 minuti." };
  const newCards = Number(f.get("flashcardsNewPerDay"));
  if (!Number.isInteger(newCards) || newCards < 0 || newCards > 500) return { error: "Le nuove flashcard al giorno devono essere tra 0 e 500." };
  const v = parsed.value;
  const { supabase, userId } = await requireUser();
  const starts = Array.from({ length: 7 }, (_, i) => String(f.get(`start_${i}`) ?? "15:00"));
  if (starts.some((t) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(t))) return { error: "Orario d'inizio non valido." };
  const { error: aErr } = await supabase
    .from("availability")
    .upsert(v.availability.map((minutes, weekday) => ({ user_id: userId, weekday, minutes, start_time: starts[weekday] })));
  const { error: pErr } = await supabase
    .from("profiles")
    .update({
      display_name: v.displayName,
      total_cfu: v.totalCfu,
      default_speed: v.defaultSpeed,
      default_coefficient: v.defaultCoefficient,
      review_days: v.reviewDays,
      pomodoro_work: v.pomodoroWork,
      pomodoro_short_break: v.pomodoroShortBreak,
      pomodoro_long_break: v.pomodoroLongBreak,
      pomodoro_long_every: v.pomodoroLongEvery,
      default_lesson_minutes: lessonMinutes,
      flashcards_new_per_day: newCards,
    })
    .eq("id", userId);
  if (aErr || pErr) return { error: "Non sono riuscito a salvare. Riprova." };
  await invalidatePlans();
  refresh();
  return { ok: "Impostazioni salvate. Il piano verrà ricalcolato." };
}

export async function addException(_: FormState, f: FormData): Promise<FormState> {
  const date = String(f.get("date") ?? "");
  const minutes = Math.round(Number(String(f.get("hours") ?? "0").replace(",", ".")) * 60);
  const note = String(f.get("note") ?? "").trim().slice(0, 200) || null;
  const startRaw = String(f.get("start_time") ?? "").trim();
  if (startRaw && !/^([01]\d|2[0-3]):[0-5]\d$/.test(startRaw)) return { error: "Orario non valido." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: "Scegli una data." };
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 1440) return { error: "Le ore devono essere tra 0 e 24." };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("availability_exceptions").upsert({ user_id: userId, date, minutes, note, start_time: startRaw || null }, { onConflict: "user_id,date" });
  if (error) return { error: "Non sono riuscito a salvare l'eccezione." };
  await invalidatePlans();
  refresh();
  return { ok: "Eccezione salvata." };
}

export async function deleteException(id: string) {
  const { supabase } = await requireUser();
  await supabase.from("availability_exceptions").delete().eq("id", id);
  await invalidatePlans();
  refresh();
}

type SubscriptionJSON = { endpoint?: string; keys?: { p256dh?: string; auth?: string } };

export async function savePushSubscription(sub: SubscriptionJSON, userAgent: string) {
  const { supabase, userId } = await requireUser();
  if (!sub.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys.auth) return { error: "Iscrizione non valida." };
  // lo stesso dispositivo può essere stato usato da un altro account: si riassegna
  await supabase.from("push_subscriptions").delete().eq("endpoint", sub.endpoint);
  const { error } = await supabase.from("push_subscriptions").insert({
    user_id: userId,
    endpoint: sub.endpoint,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    user_agent: userAgent.slice(0, 300),
  });
  if (error) return { error: "Non sono riuscito a salvare il dispositivo." };
  revalidatePath("/impostazioni");
  return {};
}

export async function removePushSubscription(endpoint: string) {
  const { supabase } = await requireUser();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
  revalidatePath("/impostazioni");
}

export async function sendTestPush(): Promise<{ error?: string; ok?: string }> {
  if (!pushConfigured()) return { error: "Le chiavi per le notifiche push non sono ancora configurate sul server." };
  const { supabase } = await requireUser();
  const { data } = await supabase.from("push_subscriptions").select("endpoint, p256dh, auth");
  if (!data?.length) return { error: "Nessun dispositivo iscritto." };
  const { sent, expired } = await sendPush(data, { title: "Notifiche attive ✅", body: "Ti avviserò 30 e 7 giorni prima delle scadenze.", url: "/amministrazione" });
  if (expired.length) await supabase.from("push_subscriptions").delete().in("endpoint", expired);
  return sent ? { ok: `Notifica inviata a ${sent} dispositivo${sent > 1 ? "i" : ""}.` } : { error: "Invio non riuscito." };
}

// ───────────── Calendario in abbonamento ─────────────

/** Crea (o sostituisce) il link segreto del calendario: il vecchio link smette di funzionare */
export async function regenerateCalendarToken(): Promise<{ error?: string }> {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("profiles").update({ calendar_token: crypto.randomUUID() }).eq("id", userId);
  if (error) return { error: "Non sono riuscito a creare il link del calendario." };
  revalidatePath("/impostazioni");
  return {};
}

export async function disableCalendar(): Promise<{ error?: string }> {
  const { supabase, userId } = await requireUser();
  const { error } = await supabase.from("profiles").update({ calendar_token: null }).eq("id", userId);
  if (error) return { error: "Non sono riuscito a disattivare il calendario." };
  revalidatePath("/impostazioni");
  return {};
}

export async function updateReminder(_: FormState, f: FormData): Promise<FormState> {
  const enabled = f.get("enabled") === "on";
  const time = String(f.get("time") ?? "20:00");
  const text = String(f.get("text") ?? "").trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { error: "Orario non valido." };
  if (!text || text.length > 500) return { error: "Scrivi il testo del promemoria (max 500 caratteri)." };
  const { supabase, userId } = await requireUser();
  const { error } = await supabase
    .from("profiles")
    .update({ exam_reminder_enabled: enabled, exam_reminder_time: time, exam_reminder_text: text })
    .eq("id", userId);
  if (error) return { error: "Non sono riuscito a salvare." };
  revalidatePath("/impostazioni");
  return { ok: enabled ? "Promemoria salvato." : "Promemoria disattivato." };
}
