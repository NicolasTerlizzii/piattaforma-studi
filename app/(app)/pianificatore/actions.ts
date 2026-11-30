"use server";

import { revalidatePath } from "next/cache";
import { getProfile, requireUser } from "@/lib/auth";
import { invalidatePlans, syncPlans } from "@/lib/plans";

export type FormState = { error?: string; ok?: string } | undefined;

function refresh() {
  revalidatePath("/pianificatore");
  revalidatePath("/");
}

export async function addPlan(_: FormState, f: FormData): Promise<FormState> {
  const examId = String(f.get("exam_id") ?? "");
  if (!examId) return { error: "Scegli un esame." };
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const { error } = await supabase.from("plans").insert({ exam_id: examId, review_days: profile.review_days });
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
  const { supabase } = await requireUser();
  const { error } = await supabase
    .from("plans")
    .update({ review_days: reviewDays, share_pct: share, target_session_id: target })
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
    await supabase.from("exams").update({ status: "in_corso" }).eq("id", item.plans.exam_id).eq("status", "da_iniziare");
  }
  if (item.kind !== "ripasso") await invalidatePlans();
  refresh();
  if (item.plans?.exam_id) revalidatePath(`/esami/${item.plans.exam_id}`);
}
