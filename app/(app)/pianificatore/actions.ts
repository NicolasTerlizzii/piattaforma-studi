"use server";

import { revalidatePath } from "next/cache";
import { getProfile, requireUser } from "@/lib/auth";
import { invalidatePlans, syncPlans } from "@/lib/plans";
import { todayInZone } from "@/lib/core/dates";
import { parsePace } from "@/lib/core/planner";

export type FormState = { error?: string; ok?: string } | undefined;

function refresh() {
  revalidatePath("/pianificatore");
  revalidatePath("/");
}

export async function addPlan(_: FormState, f: FormData): Promise<FormState> {
  const examId = String(f.get("exam_id") ?? "");
  if (!examId) return { error: "Scegli un esame." };
  const pace = parsePace(String(f.get("pace_mode") ?? "auto"), f.get("pace_value"));
  if (!pace.ok) return { error: pace.error };
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const { error } = await supabase
    .from("plans")
    .insert({ exam_id: examId, review_days: profile.review_days, pace_mode: pace.pace_mode, pace_value: pace.pace_value });
  if (error) return { error: error.code === "23505" ? "Questo esame è già nel piano." : "Non sono riuscito ad aggiungere l'esame." };
  await syncPlans(true);
  refresh();
  return { ok: "Esame aggiunto al piano." };
}

export async function updatePlan(planId: string, _: FormState, f: FormData): Promise<FormState> {
  const reviewDays = Number(f.get("review_days"));
  const shareRaw = String(f.get("share_pct") ?? "").trim();
  const share = shareRaw ? Number(shareRaw) : null;
  const target = String(f.get("target_session_id") ?? "") || null;
  if (!Number.isInteger(reviewDays) || reviewDays < 0 || reviewDays > 60) return { error: "I giorni di ripasso devono essere tra 0 e 60." };
  if (share !== null && (!Number.isInteger(share) || share < 1 || share > 100)) return { error: "La quota deve essere tra 1 e 100%." };
  const pace = parsePace(String(f.get("pace_mode") ?? "auto"), f.get("pace_value"));
  if (!pace.ok) return { error: pace.error };
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("plans")
    .update({
      review_days: reviewDays,
      // la quota % vale solo per il ritmo automatico
      share_pct: pace.pace_mode === "auto" ? share : null,
      target_session_id: target,
      pace_mode: pace.pace_mode,
      pace_value: pace.pace_value,
    })
    .eq("id", planId);
  if (error) return { error: "Non sono riuscito a salvare." };
  await syncPlans(true);
  refresh();
  return { ok: "Piano aggiornato." };
}

export async function removePlan(planId: string) {
  const { supabase } = await requireUser();
  await supabase.from("plans").delete().eq("id", planId);
  await syncPlans(true);
  refresh();
}

export async function recalculate() {
  await syncPlans(true);
  refresh();
}

/** Spunta un'attività del piano e aggiorna la lezione o l'attività collegata */
export async function setPlanItemDone(itemId: string, done: boolean) {
  const { supabase } = await requireUser();
  const { data: item } = await supabase
    .from("plan_items")
    .select("id, kind, lesson_id, task_id, end_sec, plan_id, plans(exam_id)")
    .eq("id", itemId)
    .single();
  if (!item) return;
  const now = new Date().toISOString();
  await supabase.from("plan_items").update({ completed_at: done ? now : null }).eq("id", itemId);

  if (done && item.kind === "lezione" && item.lesson_id) {
    const { data: lesson } = await supabase.from("lessons").select("duration_sec, progress_sec").eq("id", item.lesson_id).single();
    if (lesson) {
      if (lesson.duration_sec === null || item.end_sec === null || item.end_sec >= lesson.duration_sec) {
        await supabase.from("lessons").update({ completed_at: now }).eq("id", item.lesson_id);
      } else if (item.end_sec > lesson.progress_sec) {
        await supabase.from("lessons").update({ progress_sec: item.end_sec }).eq("id", item.lesson_id);
      }
    }
  }
  if (done && item.kind === "attivita" && item.task_id) {
    const { count } = await supabase
      .from("plan_items")
      .select("id", { count: "exact", head: true })
      .eq("task_id", item.task_id)
      .is("completed_at", null);
    if (!count) await supabase.from("tasks").update({ completed_at: now }).eq("id", item.task_id);
  }
  if (done && item.plans?.exam_id) {
    await supabase.from("exams").update({ status: "in_preparazione" }).eq("id", item.plans.exam_id).eq("status", "da_preparare");
  }
  if (item.kind !== "ripasso") await invalidatePlans();
  refresh();
  if (item.plans?.exam_id) revalidatePath(`/esami/${item.plans.exam_id}`);
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[0-9a-f-]{36}$/i;

/** Rinvia una lezione o un'attività: non verrà pianificata prima di `date`, e quel giorno avrà la precedenza */
export async function postponeTo(target: { lessonId?: string | null; taskId?: string | null }, date: string): Promise<{ error?: string }> {
  if (!ISO.test(date)) return { error: "Data non valida." };
  const lessonId = target.lessonId && ID.test(target.lessonId) ? target.lessonId : null;
  const taskId = !lessonId && target.taskId && ID.test(target.taskId) ? target.taskId : null;
  if (!lessonId && !taskId) return { error: "Niente da spostare." };
  const profile = await getProfile();
  const today = todayInZone(profile.timezone);
  if (date <= today) return { error: "Scegli un giorno da domani in poi." };
  const { supabase } = await requireUser();
  // sostituisce un eventuale rinvio precedente della stessa lezione/attività
  if (lessonId) await supabase.from("plan_pins").delete().eq("lesson_id", lessonId);
  else await supabase.from("plan_pins").delete().eq("task_id", taskId!);
  const { error } = await supabase.from("plan_pins").insert({ lesson_id: lessonId, task_id: taskId, pinned_on: date });
  if (error) return { error: "Non sono riuscito a spostarla." };
  await syncPlans(true);
  refresh();
  return {};
}

/** "Sposta a domani" dal pianificatore, partendo da un'attività del piano */
export async function postponePlanItem(itemId: string): Promise<{ error?: string }> {
  if (!ID.test(itemId)) return { error: "Attività non valida." };
  const { supabase } = await requireUser();
  const { data: item } = await supabase.from("plan_items").select("lesson_id, task_id, date").eq("id", itemId).single();
  if (!item) return { error: "Attività non trovata." };
  if (!item.lesson_id && !item.task_id) return { error: "Il ripasso non si può spostare: segna il giorno come libero dalle Impostazioni." };
  const next = new Date(`${item.date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return postponeTo({ lessonId: item.lesson_id, taskId: item.task_id }, next.toISOString().slice(0, 10));
}

export async function deleteCalendarEvent(id: string) {
  if (!ID.test(id)) return;
  const { supabase } = await requireUser();
  await supabase.from("calendar_events").delete().eq("id", id);
  refresh();
}

/** Mette o toglie un giorno del piano dal calendario in abbonamento */
export async function setPlanDayInCalendar(date: string, on: boolean) {
  if (!ISO.test(date)) return;
  const { supabase, userId } = await requireUser();
  if (on) await supabase.from("calendar_plan_days").upsert({ user_id: userId, date });
  else await supabase.from("calendar_plan_days").delete().eq("date", date);
  refresh();
}
